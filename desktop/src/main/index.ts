import { app, session } from 'electron'
import { isAbsolute, join } from 'node:path'
import { BRAND, STORAGE_APP_NAME } from '../shared/brand'
import { backend } from './backend'
import { backupNow } from './backup'
import { currentProfile, registerIpc } from './ipc'
import { paths } from './paths'
import { activate, currentErpWindow, decideQuit, focusCurrent, startPresentation } from './presentation'
import { store } from './store'
import { log } from './log'
import { X509Certificate } from 'node:crypto'

// The internal app name stays fixed: macOS safeStorage derives its Keychain key
// from it, so renaming would make every stored secret unreadable. The public
// "XO Arcade" name comes from the packaged bundle (productName), window titles
// and menus. The data folder is also set explicitly and never follows any name.
app.setName(STORAGE_APP_NAME)
// Explicit separate profiles are useful for installer acceptance and support;
// ordinary launches keep the original stable company-data directory.
const explicitUserData = app.commandLine.getSwitchValue('user-data-dir')
if (explicitUserData && !isAbsolute(explicitUserData)) throw new Error('--user-data-dir must be an absolute path.')
// Source (dev) runs keep their own folder and a test keychain, so they never read
// or change the installed app's companies, license or Keychain entries.
const devDefault = !app.isPackaged && !explicitUserData
if (devDefault && process.platform === 'darwin') app.commandLine.appendSwitch('use-mock-keychain')
app.setPath('userData', explicitUserData || join(app.getPath('appData'), devDefault ? `${BRAND.dataFolder}-dev` : BRAND.dataFolder))

// One copy of the app per user: a second launch focuses the current permitted
// surface (both windows count as one application) without revealing the ERP.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => focusCurrent())
}

// Preserve the existing identity so Windows recognizes upgrades and pinned shortcuts.
if (process.platform === 'win32') app.setAppUserModelId('com.manzomatech.erp.desktop')

app.whenReady().then(() => {
  // Trust only the exact LAN certificate in a cryptographically verified pairing code.
  session.defaultSession.setCertificateVerifyProc(({hostname,certificate}, callback) => {
    const profiles = store.profiles().filter(profile => profile.mode === 'lan' && profile.serverUrl && new URL(profile.serverUrl).hostname === hostname)
    if (!profiles.length) { callback(-3); return }
    try {
      const actual = new X509Certificate(certificate.data).fingerprint256.replaceAll(':','').toLowerCase()
      callback(profiles.some(profile => profile.tlsFingerprint === actual) ? 0 : -2)
    } catch { callback(-2) }
  })
  // No permission prompts from the ERP renderer (camera, geolocation…).
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'notifications' || permission === 'clipboard-sanitized-write'))
  // Handlers are registered (no work is done) so the ERP can call them once it exists.
  registerIpc(() => currentErpWindow())
  // Unpackaged runs live inside Electron.app, whose Dock icon macOS would show; packaged builds use the .icns.
  if (process.platform === 'darwin' && !app.isPackaged) app.dock?.setIcon(join(app.getAppPath(), 'resources', 'icon.png'))
  // Launch straight into the game. No ERP window, licensing, company or PHP work happens here.
  startPresentation()
  log('app', `started ${app.getVersion()} (${process.platform}), backend: ${paths.backend()}`)

  app.on('activate', () => activate())
})

/**
 * One shutdown for both windows. The first 'before-quit' asks about unfinished
 * ERP work (generic prompt); only after approval do the existing exit backup
 * and backend cleanup run, exactly once, before quitting for real.
 */
let shutdownStarted = false
let shutdownDone = false
app.on('before-quit', (event) => {
  if (shutdownDone) return
  event.preventDefault()
  if (shutdownStarted) return
  void (async () => {
    if (!await decideQuit()) return // Cancel or a failed save keeps the app (and the work) open.
    shutdownStarted = true
    try {
      const profile = currentProfile()
      if (profile?.mode === 'local' || backend.current().state === 'running') {
        try {
          if (profile?.mode === 'local' && store.prefs().autoBackup.onExit) await backupNow(profile)
        } catch (error) {
          log('backup', 'exit backup failed', String(error))
        }
        await backend.stop()
      }
    } finally {
      shutdownDone = true
      log('app', 'shutdown complete; quitting')
      app.quit()
    }
  })()
})

app.on('window-all-closed', () => {
  // Windows only close as part of an approved quit; nothing to do otherwise.
  if (process.platform !== 'darwin') app.quit()
})
