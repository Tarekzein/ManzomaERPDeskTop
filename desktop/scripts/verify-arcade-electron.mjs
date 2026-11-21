/**
 * Real Electron acceptance for the game-first launch and the game/ERP switch.
 *
 *   npm run build && npm run verify:arcade                 # the built app (out/)
 *   npm run verify:arcade -- "/path/to/XO Arcade.app"       # a packaged app (macOS)
 *   npm run verify:arcade -- "C:\\path\\XO Arcade.exe"       # a packaged app (Windows)
 *
 * Uses an isolated temporary --user-data-dir, so normal company data is never
 * opened. Pages are driven over the DevTools protocol; the main process is read
 * through its Node inspector so window visibility, titles and menus are checked
 * directly instead of inferred. No company, license or PHP is needed: this
 * covers lifecycle and concealment. Authenticated password-gate and
 * unfinished-work preservation are exercised by verify-installed.mjs.
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = process.argv[2] ? resolve(process.argv[2]) : null
const mac = process.platform === 'darwin'
const executable = !target ? electronPath
  : target.endsWith('.app') ? join(target, 'Contents/MacOS', execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleExecutable', 'raw', '-o', '-', join(target, 'Contents/Info.plist')], { encoding: 'utf8' }).trim())
  : target
if (!target && !existsSync(join(desktop, 'out/main/index.js'))) throw new Error('Build first: npm run build')

const profile = mkdtempSync(join(tmpdir(), 'xo-arcade-verify-'))
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
const ok = (name) => { results.push(name); console.log('  ✓ ' + name) }
async function freePort() { const s = createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const p = s.address().port; await new Promise((r) => s.close(r)); return p }

class Cdp {
  constructor(url) { this.url = url; this.seq = 0; this.pending = new Map() }
  async open() {
    this.ws = new WebSocket(this.url)
    await new Promise((res, rej) => { this.ws.addEventListener('open', res, { once: true }); this.ws.addEventListener('error', rej, { once: true }) })
    this.ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); const h = this.pending.get(m.id); if (h) { this.pending.delete(m.id); m.error ? h.rej(new Error(m.error.message)) : h.res(m.result) } })
    return this
  }
  /** Every call times out: a request must never hang the whole acceptance run. */
  send(method, params = {}, timeout = 30000) {
    const id = ++this.seq
    return new Promise((res, rej) => {
      const timer = setTimeout(() => { this.pending.delete(id); rej(new Error(`CDP timed out: ${method}`)) }, timeout)
      this.pending.set(id, { res: (v) => { clearTimeout(timer); res(v) }, rej: (e) => { clearTimeout(timer); rej(e) } })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  /**
   * Fire a key event without waiting for the page to acknowledge it: the main
   * process consumes the secret shortcut in before-input-event, so the page
   * never processes it and the acknowledgement may never arrive.
   */
  key(params) { this.send('Input.dispatchKeyEvent', params, 2000).catch(() => undefined) }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true, includeCommandLineAPI: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value
  }
  close() { try { this.ws.close() } catch {} }
}

let app, main, pagePort
async function waitFor(fn, label, timeout = 30000) {
  const end = Date.now() + timeout
  let last
  while (Date.now() < end) { try { last = await fn(); if (last) return last } catch (e) { last = e } await delay(120) }
  throw new Error(`Timed out: ${label}${last instanceof Error ? ` (${last.message})` : ''}`)
}
async function pages() { return (await (await fetch(`http://127.0.0.1:${pagePort}/json/list`)).json()).filter((t) => t.type === 'page') }
async function page(entry) {
  const t = await waitFor(async () => (await pages()).find((p) => new URL(p.url).pathname.endsWith(entry === 'index.html' ? '/index.html' : '/game.html') || (entry === 'index.html' && /\/renderer\/?$|:\d+\/$/.test(p.url))), `${entry} page`)
  const cdp = await new Cdp(t.webSocketDebuggerUrl).open()
  await cdp.send('Runtime.enable')
  return cdp
}

// Main-process helpers (evaluated in Electron's main process via the Node inspector).
const E = `process.mainModule.require('electron')`
const windows = () => main.eval(`${E}.BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && /(game|index)\\.html|renderer\\/?$|:\\d+\\/?$/.test(w.webContents.getURL())).map(w => ({ kind: /game\\.html/.test(w.webContents.getURL()) ? 'game' : 'erp', visible: w.isVisible(), minimized: w.isMinimized(), title: w.getTitle() }))`)
async function visible() { const list = await windows(); return { game: list.some((w) => w.kind === 'game' && w.visible && !w.minimized), erp: list.some((w) => w.kind === 'erp' && w.visible && !w.minimized), list } }
const menuText = () => main.eval(`(() => { const out = []; const walk = items => items.forEach(i => { out.push((i.label || '') + '|' + (i.accelerator || '')); if (i.submenu) walk(i.submenu.items) }); walk(${E}.Menu.getApplicationMenu()?.items ?? []); return out })()`)
/** One physical KeyO press with Shift and the platform modifier, identical for every send. */
const oKey = (type, extra = {}) => ({ type, modifiers: (mac ? 4 : 2) | 8, code: 'KeyO', key: 'O', windowsVirtualKeyCode: 79, nativeVirtualKeyCode: 79, ...extra })
async function shortcut(cdp) {
  // The real key path: the main process sees it in before-input-event.
  cdp.key(oKey('rawKeyDown'))
  cdp.key(oKey('keyUp'))
  await delay(150)
}
const phpServers = () => { try { return execFileSync('ps', ['-ax', '-o', 'command='], { encoding: 'utf8' }).split('\n').filter((l) => l.includes('server.php') && l.includes(profile)).length } catch { return 0 } }

async function launch() {
  pagePort = await freePort()
  const inspect = await freePort()
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (/^(ELECTRON_RENDERER_URL|ELECTRON_RUN_AS_NODE|NODE_OPTIONS)$/.test(key)) delete env[key]
  const args = [...(target ? [] : [desktop]), `--user-data-dir=${profile}`, `--remote-debugging-port=${pagePort}`, '--remote-debugging-address=127.0.0.1', `--inspect=127.0.0.1:${inspect}`]
  app = spawn(executable, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''; app.stdout.on('data', (d) => { output += d }); app.stderr.on('data', (d) => { output += d })
  const node = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${inspect}/json/list`)).json())[0], 'main-process inspector').catch((e) => { throw new Error(e.message + '\n' + output.slice(-2000)) })
  main = await new Cdp(node.webSocketDebuggerUrl).open()
  await main.send('Runtime.enable')
  await waitFor(async () => main.eval(`${E}.app.isReady()`), 'app ready')
}

let game, erp
try {
  console.log(`XO Arcade lifecycle acceptance (${target ?? 'built app: out/'})`)
  await launch()

  // ── Fresh launch ────────────────────────────────────────────────────────
  game = await page('game.html')
  await waitFor(async () => (await visible()).game, 'game window visible')
  await delay(1500)
  let state = await visible()
  if (state.erp || state.list.some((w) => w.kind === 'erp')) throw new Error('An ERP window exists at launch')
  if ((await pages()).some((p) => /index\.html/.test(p.url))) throw new Error('The ERP page loaded at launch')
  ok('Fresh launch shows only the game; no ERP window or page is created')
  if (phpServers() !== 0) throw new Error('PHP started at launch')
  if (existsSync(join(profile, 'companies'))) throw new Error('Company data touched at launch')
  ok('Launch starts no PHP backend and touches no company data')
  if (state.list.some((w) => w.title !== 'XO Arcade')) throw new Error('Window title is not XO Arcade: ' + JSON.stringify(state.list))
  ok('Game window title is XO Arcade')
  if (!await game.eval(`window.arcade?.isArcade === true && typeof window.erp === 'undefined' && typeof require === 'undefined' && typeof process === 'undefined'`)) throw new Error('Game bridge is not minimal')
  ok('Game page has only the minimal arcade bridge (no window.erp, no Node)')
  await waitFor(() => game.eval(`document.querySelectorAll('[data-cell]').length === 9`), 'board rendered')
  ok('Playable 3×3 board renders')
  let menu = (await menuText()).join('\n')
  if (/Switch company|تبديل الشركة|Back up|نسخة احتياطية|ManzomaERP|منظومة|data folder|مجلد البيانات|Shift\+O/i.test(menu)) throw new Error('Game menu exposes ERP items:\n' + menu)
  ok('Game menu contains only game commands (no ERP items or shortcut hint)')
  const gameText = await game.eval(`document.body.innerText`)
  if (/manzoma|منظومة|\berp\b|company|شركة|invoice|فاتورة|⇧⌘O|Shift\+O/i.test(gameText)) throw new Error('Game UI mentions the ERP or the shortcut')
  ok('Game interface shows no ERP reference or shortcut hint')

  // Play a move so we can prove the match survives switching.
  await game.eval(`document.querySelector('[data-cell="4"]').click()`)
  await waitFor(() => game.eval(`document.querySelector('[data-cell="4"]').classList.contains('cell-x')`), 'human move placed')

  // ── Reveal through the real shortcut ────────────────────────────────────
  await game.eval(`document.querySelector('[data-cell="0"]').focus()`)
  await shortcut(game)
  await waitFor(async () => { const s = await visible(); return s.erp && !s.game }, 'ERP revealed by the shortcut and game hidden', 45000)
  erp = await page('index.html')
  ok('Cmd/Ctrl+Shift+O in the game reveals the ERP (created on first reveal) and hides the game')
  await waitFor(() => erp.eval(`Boolean(document.querySelector('[data-return-to-game]'))`), 'Return to game control')
  ok('ERP shows a visible Return to game control (activation screen)')
  if (!await erp.eval(`Boolean(window.erp?.privacy)`)) throw new Error('ERP bridge lacks privacy operations')
  menu = (await menuText()).join('\n')
  if (!/Switch company\|CmdOrCtrl\+Shift\+C|تبديل الشركة\|CmdOrCtrl\+Shift\+C/.test(menu)) throw new Error('ERP menu lacks Switch company on Cmd/Ctrl+Shift+C:\n' + menu)
  if (/Shift\+O/.test(menu)) throw new Error('Cmd/Ctrl+Shift+O is still a menu accelerator')
  ok('ERP menu is installed while visible; Switch company moved to Cmd/Ctrl+Shift+C')
  await erp.eval(`document.title = 'Some Company — Invoice 42'`)
  await delay(300)
  if ((await windows()).some((w) => w.title !== 'XO Arcade')) throw new Error('A page title leaked into the native window title')
  ok('Page titles never replace the XO Arcade native window title')

  // ── Hide through the shortcut in the ERP ────────────────────────────────
  await shortcut(erp)
  await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'game back after shortcut in ERP')
  if (!await game.eval(`document.querySelector('[data-cell="4"]').classList.contains('cell-x')`)) throw new Error('Game match lost across switching')
  ok('Shortcut in the ERP returns to the game; the current match is preserved')
  menu = (await menuText()).join('\n')
  if (/Switch company|تبديل الشركة/.test(menu)) throw new Error('ERP menu still installed while the game is visible')
  ok('Game menu is reinstalled when returning to the game')

  // ── Rapid switching: always exactly one surface ─────────────────────────
  for (let i = 0; i < 8; i++) {
    const s = await visible()
    await shortcut(s.erp ? erp : game)
    await waitFor(async () => { const v = await visible(); return v.game !== v.erp && v.erp === !s.erp }, `toggle ${i + 1}`)
  }
  const end = await visible()
  if (end.game === end.erp) throw new Error('Both or neither surface visible after rapid switching')
  if (end.erp) { await shortcut(erp); await waitFor(async () => (await visible()).game, 'settle to game') }
  ok('Rapid repeated switching keeps exactly one surface visible')

  // ── Held key repeats switch only once ───────────────────────────────────
  game.key(oKey('rawKeyDown'))
  for (let i = 0; i < 5; i++) game.key(oKey('rawKeyDown', { autoRepeat: true }))
  game.key(oKey('keyUp'))
  await waitFor(async () => (await visible()).erp, 'held key reveals once')
  await delay(600)
  if (!(await visible()).erp) throw new Error('Held key repeats toggled more than once')
  ok('Holding the shortcut switches once (repeats ignored)')

  // ── Return to game button ───────────────────────────────────────────────
  await erp.eval(`document.querySelector('[data-return-to-game]').click()`)
  await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'Return to game button')
  ok('Return to game button hides the ERP and shows the game')

  // ── Minimize conceals; restoring shows the game ─────────────────────────
  await shortcut(game); await waitFor(async () => (await visible()).erp, 'reveal for minimize')
  const ERP_WIN = `${E}.BrowserWindow.getAllWindows().find(w => !/game\\.html/.test(w.webContents.getURL()) && /(index\\.html|renderer\\/?|:\\d+\\/?)$/.test(w.webContents.getURL()))`
  await main.eval(`${ERP_WIN}?.minimize()`)
  await delay(1500)
  // Some sessions (e.g. an app launched in the background) cannot miniaturize
  // windows at all. Then drive the same handler through the window event.
  const osMinimized = await main.eval(`${ERP_WIN}?.isMinimized() === true || ${ERP_WIN}?.isVisible() === false`)
  if (!osMinimized) await main.eval(`${ERP_WIN}?.emit('minimize')`)
  await waitFor(async () => { const l = await windows(); return !l.find((w) => w.kind === 'erp').visible }, 'ERP hidden on minimize')
  if ((await visible()).erp) throw new Error('ERP still visible after minimize')
  await main.eval(`(() => { const g = ${E}.BrowserWindow.getAllWindows().find(w => /game\\.html/.test(w.webContents.getURL())); if (g.isMinimized()) g.restore(); g.show() })()`)
  await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'restore shows the game')
  ok(`Minimizing the ERP conceals it; restoring the app shows the game${osMinimized ? '' : ' (OS miniaturize unavailable in this session: verified via the minimize event)'}`)

  // A stray ERP window shown outside a reveal (e.g. restored from the Dock) is re-concealed.
  await main.eval(`${ERP_WIN}?.show()`)
  await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'unsanctioned ERP show is re-concealed')
  ok('An ERP window shown outside a sanctioned reveal is immediately re-concealed')

  // ── Computer lock and sleep conceal without revealing on resume ─────────
  for (const event of ['lock-screen', 'suspend']) {
    await shortcut(game); await waitFor(async () => (await visible()).erp, `reveal before ${event}`)
    await main.eval(`${E}.powerMonitor.emit('${event}')`)
    await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, `${event} conceals`)
    await main.eval(`${E}.powerMonitor.emit('${event === 'lock-screen' ? 'unlock-screen' : 'resume'}')`)
    await delay(500)
    if ((await visible()).erp) throw new Error(`${event} recovery revealed the ERP`)
  }
  ok('Computer lock and sleep conceal the ERP; unlock/resume do not reveal it')

  // ── Reload returns to the game ──────────────────────────────────────────
  await shortcut(game); await waitFor(async () => (await visible()).erp, 'reveal before reload')
  erp.close()
  await main.eval(`${E}.BrowserWindow.getAllWindows().find(w => !/game\\.html/.test(w.webContents.getURL()) && w.isVisible())?.webContents.reload()`)
  await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'reload returns to the game')
  await delay(1500)
  if ((await visible()).erp) throw new Error('A reloaded ERP revealed itself')
  erp = await page('index.html')
  ok('Reloading the ERP returns to the game and does not reveal itself afterwards')

  // ── Renderer failure returns to the game; next reveal recreates it ──────
  await shortcut(game); await waitFor(async () => (await visible()).erp, 'reveal before crash')
  erp.close()
  await main.eval(`${E}.BrowserWindow.getAllWindows().find(w => !/game\\.html/.test(w.webContents.getURL()))?.webContents.forcefullyCrashRenderer()`)
  await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'crash returns to the game')
  await shortcut(game)
  await waitFor(async () => (await visible()).erp, 'reveal after crash recreates the ERP', 45000)
  erp = await page('index.html')
  await shortcut(erp); await waitFor(async () => (await visible()).game, 'back to game after crash test')
  ok('A crashed ERP renderer returns to the game and is recreated on the next reveal')

  // ── Second launch focuses the permitted surface, never the ERP ──────────
  const second = spawn(executable, [...(target ? [] : [desktop]), `--user-data-dir=${profile}`], { stdio: 'ignore' })
  await new Promise((r) => { const t = setTimeout(r, 15000); second.once('exit', () => { clearTimeout(t); r() }) })
  await delay(800)
  { const s = await visible(); if (!s.game || s.erp) throw new Error('Second launch revealed the ERP or lost the game') }
  ok('A second launch keeps the game in front and does not reveal the ERP')

  // ── macOS activation with nothing visible returns to the game ───────────
  if (mac) {
    await main.eval(`${E}.BrowserWindow.getAllWindows().forEach(w => w.hide())`)
    await main.eval(`${E}.app.emit('activate', {}, false)`)
    await waitFor(async () => { const s = await visible(); return s.game && !s.erp }, 'activate shows the game')
    ok('macOS Dock activation with no visible window shows the game')
  }

  // ── Quit: one application across both windows ───────────────────────────
  // Node keeps a process alive at exit while a debugger is attached, so schedule
  // the close, then disconnect every inspector session before waiting.
  const exited = new Promise((r) => app.once('exit', (code) => r(code)))
  await main.eval(`setTimeout(() => ${E}.BrowserWindow.getAllWindows().find(w => /game\\.html/.test(w.webContents.getURL()))?.close(), 300), true`)
  for (const c of [game, erp, main]) c?.close()
  game = erp = main = null
  const code = await Promise.race([exited, delay(20000).then(() => { throw new Error('Closing the game window did not quit the application') })])
  if (code !== 0) throw new Error(`Application exited with code ${code}`)
  app = null
  ok('Closing a window quits the whole application cleanly (exit 0, no hidden process left behind)')

  writeFileSync(join(profile, 'arcade-result.json'), JSON.stringify({ result: 'passed', target: target ?? 'out/', results }, null, 2))
  console.log(JSON.stringify({ result: 'passed', checks: results.length }))
} catch (error) {
  console.error('FAILED: ' + (error instanceof Error ? error.message : String(error)))
  try { console.error('Windows: ' + JSON.stringify(await windows())) } catch {}
  try { if (game) writeFileSync(join(profile, 'game-failure.png'), Buffer.from((await game.send('Page.captureScreenshot')).data, 'base64')) } catch {}
  console.error('Evidence: ' + profile)
  process.exitCode = 1
} finally {
  for (const c of [game, erp, main]) c?.close()
  if (app && app.exitCode === null) { app.kill('SIGTERM'); await delay(1500); if (app.exitCode === null) app.kill('SIGKILL') }
  if (process.exitCode !== 1) rmSync(profile, { recursive: true, force: true })
}
