import { contextBridge, ipcRenderer } from 'electron'
import type { ArcadeBridge, GameMenuCommand } from '../shared/types'

/**
 * The game window's entire bridge. It deliberately exposes no invoke channel:
 * the game cannot request any privileged operation, read tokens, licensing,
 * company data or paths. The initial locale arrives as a launch argument rather
 * than over IPC, and the only messages are one-way pushes from the main process.
 */
const localeArg = process.argv.find((arg) => arg.startsWith('--arcade-locale='))?.split('=')[1]

const arcade: ArcadeBridge = {
  isArcade: true,
  locale: localeArg === 'en' ? 'en' : 'ar',
  platform: process.platform,
  onMenu: (callback) => {
    const listener = (_: unknown, command: GameMenuCommand) => callback(command)
    ipcRenderer.on('game:menu', listener)
    return () => ipcRenderer.removeListener('game:menu', listener)
  },
  onNotice: (callback) => {
    const listener = (_: unknown, notice: 'retry') => callback(notice)
    ipcRenderer.on('game:notice', listener)
    return () => ipcRenderer.removeListener('game:notice', listener)
  },
}

contextBridge.exposeInMainWorld('arcade', arcade)
