import { app, BrowserWindow, dialog, ipcMain, powerMonitor, session, shell, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { join } from 'node:path'
import { ARCADE } from '../shared/brand'
import type { PrivacyState } from '../shared/types'
import { killStaleServer } from './backend'
import { log } from './log'
import { buildErpMenu, buildGameMenu } from './menu'
import { paths } from './paths'
import { store } from './store'
import { type GamePresentation, type Mode, TransitionController } from './transition'

/**
 * Presentation coordinator: one game window (created at launch) and one ERP
 * window (created on first reveal), with at most one visible at a time. All
 * switching goes through {@link TransitionController}; this module only adapts
 * it to real windows, menus, the secret shortcut and OS lifecycle events.
 */

/** Game-only storage, isolated from the ERP's default session (tokens, drafts, workspaces). */
const GAME_PARTITION = 'persist:arcade'
/** How long a reveal may wait for the ERP's protected screen before giving up. */
const REVEAL_TIMEOUT_MS = 20_000
const ICON = () => join(app.getAppPath(), 'resources', 'icon.png')

let gameWindow: BrowserWindow | null = null
let erpWindow: BrowserWindow | null = null
let erpShownOnce = false
let revealTimer: NodeJS.Timeout | null = null

const transition = new TransitionController({
  ensureErpWindow: () => { ensureErpWindow() },
  showErp: () => {
    clearRevealTimer()
    const erp = erpWindow
    if (!erp || erp.isDestroyed()) return
    if (!erpShownOnce) { erpShownOnce = true; erp.maximize() }
    if (erp.isMinimized()) erp.restore()
    // A re-shown window can briefly present its last composited frame (the
    // workspace from before the hide). Show it transparent, let the renderer
    // produce fresh frames of the protected screen, then make it opaque; the
    // game is hidden only after that. Opacity is unsupported on Linux.
    const fade = process.platform !== 'linux'
    const hideGame = () => { if (gameWindow && !gameWindow.isDestroyed() && gameWindow.isVisible()) gameWindow.hide() }
    if (fade) erp.setOpacity(0)
    erp.show()
    erp.focus()
    if (!fade) { hideGame(); return }
    const painted = erp.webContents.executeJavaScript('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', true).catch(() => false)
    void Promise.race([painted, new Promise((resolve) => setTimeout(resolve, 600))]).then(() => {
      // A hide that arrived meanwhile already took over; leave the ERP hidden.
      if (erp.isDestroyed() || transition.mode !== 'erp') return
      erp.setOpacity(1)
      hideGame()
    })
  },
  showGame: (presentation) => showGame(presentation),
  sendPrepare: (state) => send(erpWindow, 'privacy:prepare', state),
  sendHide: (revision) => send(erpWindow, 'privacy:hide', { revision }),
  onModeChange: () => refreshMenu(),
  onRevealTimeout: () => {
    log('presentation', 'reveal preparation timed out')
    send(gameWindow, 'game:notice', 'retry')
  },
})

function send(win: BrowserWindow | null, channel: string, payload: unknown): void {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(channel, payload)
}

function clearRevealTimer(): void {
  if (revealTimer) { clearTimeout(revealTimer); revealTimer = null }
}

/**
 * The secret switch: Cmd+Shift+O on macOS, Ctrl+Shift+O elsewhere. Matched on
 * the physical key code so it works with Arabic (and other) layouts. Extra Alt,
 * the "wrong" platform modifier, key repeats and IME composition are rejected.
 */
export function isSecretShortcut(input: Pick<Electron.Input, 'type' | 'code' | 'isAutoRepeat' | 'isComposing' | 'shift' | 'control' | 'alt' | 'meta'>, platform = process.platform): boolean {
  if (input.type !== 'keyDown' || input.isAutoRepeat || input.isComposing) return false
  if (input.code !== 'KeyO' || !input.shift || input.alt) return false
  return platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta
}

function attachShortcut(contents: WebContents): void {
  // Runs before the page and before menu accelerators, so it switches from any
  // state: activation, login, an open modal, or password entry.
  contents.on('before-input-event', (event, input) => {
    if (!isSecretShortcut(input)) return
    event.preventDefault()
    toggle()
  })
}

function toggle(): void {
  if (transition.mode === 'game') reveal()
  else transition.hide('focus')
}

function reveal(): void {
  transition.reveal()
  clearRevealTimer()
  const revision = transition.awaitingReveal
  if (revision !== null) revealTimer = setTimeout(() => transition.revealTimedOut(revision), REVEAL_TIMEOUT_MS)
}

/** Keep both native titles on the arcade name; never let a page put a company name there. */
function lockTitle(win: BrowserWindow): void {
  win.on('page-title-updated', (event) => event.preventDefault())
}

function restrictNavigation(win: BrowserWindow, entry: 'index.html' | 'game.html'): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    // Each window may only stay on its own entry; the game can never navigate into the ERP.
    if (!isEntryUrl(url, entry)) event.preventDefault()
  })
}

/** Whether `url` is exactly this window's own entry page (dev server or packaged file). */
export function isEntryUrl(url: string, entry: 'index.html' | 'game.html', devUrl = paths.isDev ? process.env.ELECTRON_RENDERER_URL : undefined): boolean {
  try {
    const target = new URL(url)
    if (devUrl) {
      const base = new URL(devUrl)
      if (target.origin !== base.origin) return false
      const root = base.pathname.replace(/\/*$/, '/')
      const allowed = entry === 'index.html' ? [root, root + 'index.html'] : [root + 'game.html']
      return allowed.includes(target.pathname)
    }
    return target.protocol === 'file:' && target.pathname.endsWith('/renderer/' + entry)
  } catch { return false }
}

function loadEntry(win: BrowserWindow, entry: 'index.html' | 'game.html'): void {
  if (paths.isDev && process.env.ELECTRON_RENDERER_URL) void win.loadURL(new URL(entry === 'index.html' ? '' : entry, process.env.ELECTRON_RENDERER_URL.replace(/\/?$/, '/')).toString())
  else void win.loadFile(join(__dirname, '../renderer', entry))
}

function createGameWindow(): BrowserWindow {
  const prefs = store.prefs()
  const win = new BrowserWindow({
    title: ARCADE.name,
    width: 980,
    height: 760,
    minWidth: 720,
    minHeight: 600,
    show: false,
    center: true,
    backgroundColor: '#0a0b1e',
    icon: ICON(),
    webPreferences: {
      preload: join(__dirname, '../preload/game.js'),
      partition: GAME_PARTITION,
      // The game learns only the desktop locale, as a launch argument (no IPC).
      additionalArguments: [`--arcade-locale=${prefs.locale}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  })
  lockTitle(win)
  restrictNavigation(win, 'game.html')
  attachShortcut(win.webContents)
  win.once('ready-to-show', () => { if (transition.mode === 'game') { win.show(); win.focus() } })
  win.on('close', (event) => requestQuit(event))
  win.on('closed', () => { gameWindow = null })
  loadEntry(win, 'game.html')
  return win
}

function ensureErpWindow(): BrowserWindow {
  if (erpWindow && !erpWindow.isDestroyed()) return erpWindow
  // Clean up an orphaned server from a crashed earlier run, on first ERP use only.
  killStaleServer()
  const prefs = store.prefs()
  erpShownOnce = false
  const win = new BrowserWindow({
    title: ARCADE.name,
    width: 1440,
    height: 880,
    minWidth: 1100,
    minHeight: 680,
    show: false,
    backgroundColor: prefs.theme === 'light' ? '#f6f7fb' : '#0b0d16',
    icon: ICON(),
    autoHideMenuBar: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
      // Keep rendering while hidden so the concealed screen is what the window
      // holds when re-shown, and so timers (status, drafts) keep normal pace.
      backgroundThrottling: false,
    },
  })
  erpWindow = win
  lockTitle(win)
  attachShortcut(win.webContents)
  // External links open in the browser, but only while the ERP is actually on screen and unlocked.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && privateOutputAllowed()) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => { if (!isEntryUrl(url, 'index.html')) event.preventDefault() })
  win.webContents.on('did-finish-load', () => {
    win.webContents.setZoomFactor(Math.min(Math.max(store.prefs().zoom || 1, 0.7), 1.6))
  })
  // The first main-frame navigation is the initial load. Any later one is a
  // reload (menu, devtools, recovery) — even one issued before the first load
  // finished — and loses the protected screen: return to the game and require
  // a fresh preparation.
  let mainFrameNavigations = 0
  win.webContents.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || details.isSameDocument) return
    if (++mainFrameNavigations > 1) transition.erpLost()
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    log('presentation', 'ERP renderer gone', details.reason)
    transition.erpLost()
    // Recreate cleanly on the next reveal.
    erpWindow = null
    if (!win.isDestroyed()) win.destroy()
  })
  // Minimizing conceals: restoring the application shows the game.
  win.on('minimize', () => { if (transition.mode === 'erp') transition.hide('minimized') })
  // Only a sanctioned reveal may show the ERP. If the OS shows it any other way
  // (e.g. a stray minimized window restored from the Dock/taskbar), conceal it
  // again at once and bring the game forward. The renderer is already concealed.
  const unsanctioned = () => {
    if (transition.mode === 'erp' || win.isDestroyed()) return
    win.hide()
    showGame('focus')
  }
  win.on('show', unsanctioned)
  win.on('restore', unsanctioned)
  win.on('close', (event) => requestQuit(event))
  win.on('closed', () => { if (erpWindow === win) erpWindow = null })
  loadEntry(win, 'index.html')
  return win
}

function showGame(presentation: GamePresentation): void {
  const game = gameWindow && !gameWindow.isDestroyed() ? gameWindow : (gameWindow = createGameWindow())
  if (presentation === 'focus') {
    if (game.isMinimized()) game.restore()
    game.show()
    game.focus()
  } else if (presentation === 'inactive') {
    // Lock/sleep: never steal focus, and leave a minimized game minimized.
    if (!game.isVisible() && !game.isMinimized()) game.showInactive()
  } else if (!game.isMinimized()) {
    if (!game.isVisible()) game.showInactive()
    game.minimize()
  }
  // Hide directly (also when minimized): restoring first would flash the ERP on screen.
  if (erpWindow && !erpWindow.isDestroyed() && (erpWindow.isVisible() || erpWindow.isMinimized())) erpWindow.hide()
}

/** Rebuild only the visible mode's menu; a hidden ERP never reinstalls its own. */
export function refreshMenu(): void {
  const locale = store.prefs().locale
  if (transition.mode === 'erp' && erpWindow && !erpWindow.isDestroyed()) buildErpMenu(erpWindow, locale, privateOutputAllowed)
  else buildGameMenu((command) => send(gameWindow, 'game:menu', command), locale)
}

// ── Queries used by IPC gating ───────────────────────────────────────────────

/** True only for the registered ERP window's main frame. */
export function isErpSender(event: IpcMainInvokeEvent): boolean {
  const win = erpWindow
  if (!win || win.isDestroyed() || event.sender !== win.webContents) return false
  const frame = event.senderFrame, main = win.webContents.mainFrame
  return Boolean(frame && frame.processId === main.processId && frame.routingId === main.routingId)
}

/** The ERP is on screen and its workspace is not behind the privacy veil. */
export function erpPresentable(): boolean {
  return transition.mode === 'erp' && Boolean(erpWindow && !erpWindow.isDestroyed() && erpWindow.isVisible())
}

/** Private ERP output (notifications, dialogs, opened files) is allowed right now. */
export function privateOutputAllowed(): boolean {
  return erpPresentable() && !transition.veil
}

export function currentErpWindow(): BrowserWindow | null {
  return erpWindow && !erpWindow.isDestroyed() ? erpWindow : null
}

export function currentMode(): Mode { return transition.mode }

/** The window that should parent an app-level prompt: whichever is permitted to be visible. */
function promptParent(): BrowserWindow | undefined {
  const win = transition.mode === 'erp' ? erpWindow : gameWindow
  return win && !win.isDestroyed() && win.isVisible() ? win : undefined
}

// ── Privacy IPC (ERP window only) ────────────────────────────────────────────

function guarded<T extends unknown[]>(channel: string, listener: (...args: T) => unknown): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isErpSender(event)) throw new Error('Not permitted.')
    return listener(...(args as T))
  })
}

let quitRequestSeq = 0
const quitReplies = new Map<number, (value: boolean) => void>()

function registerPrivacyIpc(): void {
  guarded('privacy:state', (): PrivacyState => transition.state())
  guarded('privacy:return-to-game', () => { if (transition.mode === 'erp' || transition.awaitingReveal !== null) transition.hide('focus') })
  guarded('privacy:ready', (revision: unknown) => transition.ready(Number(revision)))
  guarded('privacy:unlocked', (revision: unknown) => transition.markUnlocked(Number(revision)))
  guarded('erp:quit-reply', (id: unknown, value: unknown) => {
    const resolve = quitReplies.get(Number(id))
    if (resolve) { quitReplies.delete(Number(id)); resolve(value === true) }
  })
}

/** Ask the ERP renderer a quit question; a missing or hung renderer answers `fallback`. */
function askErp(kind: 'dirty' | 'save' | 'discard', fallback: boolean, timeout: number): Promise<boolean> {
  const win = currentErpWindow()
  if (!win || win.webContents.isDestroyed() || win.webContents.isCrashed()) return Promise.resolve(fallback)
  const id = ++quitRequestSeq
  return new Promise((resolve) => {
    const timer = setTimeout(() => { quitReplies.delete(id); log('presentation', `quit question '${kind}' unanswered; assuming ${fallback}`); resolve(fallback) }, timeout)
    quitReplies.set(id, (value) => { clearTimeout(timer); resolve(value) })
    win.webContents.send('erp:quit-request', { id, kind })
  })
}

// ── Quit: one application across both windows ────────────────────────────────

type QuitState = 'idle' | 'deciding' | 'approved'
let quitState: QuitState = 'idle'

/** Closing either window runs the same application-wide quit flow. */
function requestQuit(event: Electron.Event): void {
  if (quitState === 'approved') { log('presentation', 'window closing for an approved quit'); return }
  event.preventDefault()
  app.quit()
}

/**
 * Called from app 'before-quit'. Asks about unfinished ERP work with a generic,
 * game-branded prompt (no company or document details) parented to the visible
 * window, never bringing the ERP forward. Save failures or Cancel keep the work.
 */
export async function decideQuit(): Promise<boolean> {
  if (quitState === 'approved') return true
  if (quitState === 'deciding') return false
  quitState = 'deciding'
  try {
    // A hung or crashed renderer cannot report; err on the side of asking.
    const dirty = await askErp('dirty', Boolean(currentErpWindow()), 4000)
    log('presentation', `quit requested; unfinished work: ${dirty ? 'yes' : 'no'}`)
    if (dirty) {
      const ar = store.prefs().locale === 'ar'
      const options: Electron.MessageBoxOptions = {
        type: 'question',
        title: ARCADE.name,
        message: ar ? 'لديك تغييرات غير محفوظة.' : 'You have unsaved changes.',
        detail: ar ? 'هل تريد حفظ المسودات قبل الإغلاق؟' : 'Save drafts before quitting?',
        buttons: ar ? ['حفظ المسودات', 'تجاهل', 'إلغاء'] : ['Save drafts', 'Discard', 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
      }
      const parent = promptParent()
      const { response } = parent ? await dialog.showMessageBox(parent, options) : await dialog.showMessageBox(options)
      if (response === 2) { quitState = 'idle'; return false }
      const ok = await askErp(response === 0 ? 'save' : 'discard', false, 15_000)
      if (!ok) {
        // Saving failed or is unsupported for a form: keep everything and stay open.
        const failure: Electron.MessageBoxOptions = {
          type: 'warning', title: ARCADE.name, noLink: true, buttons: [ar ? 'حسناً' : 'OK'],
          message: ar ? 'تعذر الحفظ. لم يتم الإغلاق.' : 'Could not save. The app is still open.',
        }
        if (parent) await dialog.showMessageBox(parent, failure); else await dialog.showMessageBox(failure)
        quitState = 'idle'
        return false
      }
    }
    quitState = 'approved'
    return true
  } catch (error) {
    log('presentation', 'quit decision failed', error instanceof Error ? error.stack : String(error))
    quitState = 'idle'
    return false
  }
}


// ── Lifecycle ────────────────────────────────────────────────────────────────

export function startPresentation(): void {
  // The game partition gets no permissions at all (camera, notifications, …).
  session.fromPartition(GAME_PARTITION).setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  registerPrivacyIpc()
  gameWindow = createGameWindow()
  refreshMenu()

  // Computer lock (macOS/Windows) and sleep conceal without stealing focus; unlock/resume never reveal.
  const conceal = () => { if (transition.mode === 'erp' || transition.awaitingReveal !== null) transition.hide('inactive') }
  powerMonitor.on('lock-screen', conceal)
  powerMonitor.on('suspend', conceal)
}

/** A second launch focuses the current permitted surface and never reveals a concealed ERP. */
export function focusCurrent(): void {
  if (transition.mode === 'erp' && erpWindow && !erpWindow.isDestroyed()) {
    if (erpWindow.isMinimized()) { transition.hide('focus'); return }
    erpWindow.show(); erpWindow.focus()
    return
  }
  showGame('focus')
}

/** macOS Dock activation: with nothing visible, return to the game. */
export function activate(): void {
  const visible = [gameWindow, erpWindow].some((win) => win && !win.isDestroyed() && win.isVisible() && !win.isMinimized())
  if (visible) return
  if (transition.mode === 'erp') transition.hide('focus')
  else showGame('focus')
}
