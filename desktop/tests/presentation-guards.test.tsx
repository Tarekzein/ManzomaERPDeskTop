import { describe, expect, it, vi } from 'vitest'

// The coordinator imports Electron; stub only what module evaluation touches.
vi.mock('electron', () => ({
  app: { getAppPath: () => '/app', isPackaged: false, getVersion: () => '1.0.0', getPath: () => '/tmp' },
  BrowserWindow: class {},
  Menu: { setApplicationMenu: () => undefined, buildFromTemplate: () => ({}) },
  dialog: {}, ipcMain: { handle: () => undefined }, powerMonitor: { on: () => undefined },
  session: {}, shell: {}, safeStorage: {}, Notification: class {},
}))

const { isSecretShortcut, isEntryUrl } = await import('../src/main/presentation')

const key = (over: Partial<Parameters<typeof isSecretShortcut>[0]>) => ({ type: 'keyDown', code: 'KeyO', isAutoRepeat: false, isComposing: false, shift: true, control: false, alt: false, meta: false, ...over })

describe('secret shortcut', () => {
  it('is Cmd+Shift+O on macOS', () => {
    expect(isSecretShortcut(key({ meta: true }), 'darwin')).toBe(true)
    expect(isSecretShortcut(key({ control: true }), 'darwin')).toBe(false)
  })
  it('is Ctrl+Shift+O on Windows and Linux', () => {
    for (const platform of ['win32', 'linux'] as const) {
      expect(isSecretShortcut(key({ control: true }), platform)).toBe(true)
      expect(isSecretShortcut(key({ meta: true }), platform)).toBe(false)
    }
  })
  it('matches the physical key, so an Arabic layout (key "خ") still works', () => {
    expect(isSecretShortcut({ ...key({ meta: true }), key: 'خ' } as never, 'darwin')).toBe(true)
  })
  it('rejects repeats, composition, key-up, extra Alt and a missing Shift', () => {
    expect(isSecretShortcut(key({ meta: true, isAutoRepeat: true }), 'darwin')).toBe(false)
    expect(isSecretShortcut(key({ meta: true, isComposing: true }), 'darwin')).toBe(false)
    expect(isSecretShortcut(key({ meta: true, type: 'keyUp' }), 'darwin')).toBe(false)
    expect(isSecretShortcut(key({ meta: true, alt: true }), 'darwin')).toBe(false)
    expect(isSecretShortcut(key({ meta: true, shift: false }), 'darwin')).toBe(false)
  })
  it('does not fire for the new Switch company shortcut', () => {
    expect(isSecretShortcut(key({ meta: true, code: 'KeyC' }), 'darwin')).toBe(false)
  })
})

describe('window entry restriction', () => {
  it('keeps each packaged window on its own entry', () => {
    expect(isEntryUrl('file:///Apps/XO.app/Contents/Resources/app.asar/out/renderer/game.html', 'game.html', undefined)).toBe(true)
    expect(isEntryUrl('file:///Apps/XO.app/Contents/Resources/app.asar/out/renderer/index.html', 'game.html', undefined)).toBe(false)
    expect(isEntryUrl('file:///Apps/XO.app/Contents/Resources/app.asar/out/renderer/index.html', 'index.html', undefined)).toBe(true)
    expect(isEntryUrl('https://example.com/out/renderer/game.html', 'game.html', undefined)).toBe(false)
  })
  it('keeps each development window on its own dev-server entry', () => {
    const dev = 'http://localhost:5173'
    expect(isEntryUrl('http://localhost:5173/game.html', 'game.html', dev)).toBe(true)
    expect(isEntryUrl('http://localhost:5173/', 'game.html', dev)).toBe(false)
    expect(isEntryUrl('http://localhost:5173/', 'index.html', dev)).toBe(true)
    expect(isEntryUrl('http://localhost:5173/index.html', 'index.html', dev)).toBe(true)
    expect(isEntryUrl('http://localhost:5173/game.html', 'index.html', dev)).toBe(false)
    expect(isEntryUrl('http://evil.test:5173/game.html', 'game.html', dev)).toBe(false)
  })
})
