import { app, BrowserWindow, Menu, shell, type MenuItemConstructorOptions } from 'electron'
import type { GameMenuCommand, MenuCommand } from '../shared/types'
import { ARCADE, BRAND } from '../shared/brand'
import { paths } from './paths'

const isMac = process.platform === 'darwin'

/** macOS application menu: always titled with the arcade name, in both modes. */
function macAppMenu(ar: boolean, extra: MenuItemConstructorOptions[] = []): MenuItemConstructorOptions {
  const t = (a: string, e: string) => (ar ? a : e)
  return {
    label: ARCADE.name,
    submenu: [
      ...extra,
      ...(extra.length ? [{ type: 'separator' } as MenuItemConstructorOptions] : []),
      { label: t(`إخفاء ${ARCADE.name}`, `Hide ${ARCADE.name}`), role: 'hide' },
      { label: t('إخفاء الآخرين', 'Hide Others'), role: 'hideOthers' },
      { label: t('إظهار الكل', 'Show All'), role: 'unhide' },
      { type: 'separator' },
      { label: t(`إنهاء ${ARCADE.name}`, `Quit ${ARCADE.name}`), role: 'quit' },
    ],
  }
}

/**
 * The game's native menu. It contains only game commands: no business
 * commands, ERP folders or ERP "About", and no hint of any other mode.
 */
export function buildGameMenu(send: (command: GameMenuCommand) => void, locale: 'ar' | 'en'): void {
  const ar = locale === 'ar'
  const t = (a: string, e: string) => (ar ? a : e)
  const about: MenuItemConstructorOptions = { label: t(`حول ${ARCADE.name}`, `About ${ARCADE.name}`), click: () => send('about-game') }
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [macAppMenu(ar, [about])] : []),
    {
      label: t('اللعبة', 'Game'),
      submenu: [
        { label: t('جولة جديدة', 'New round'), accelerator: 'CmdOrCtrl+N', click: () => send('new-round') },
        { label: t('تصفير النتائج…', 'Reset scores…'), click: () => send('reset-scores') },
        { type: 'separator' },
        { label: t('تشغيل/كتم الصوت', 'Sound on/off'), click: () => send('toggle-sound') },
        ...(isMac ? [] : [{ type: 'separator' } as MenuItemConstructorOptions, { label: t('خروج', 'Quit'), role: 'quit' } as MenuItemConstructorOptions]),
      ],
    },
    {
      label: t('عرض', 'View'),
      submenu: [
        { label: t('ملء الشاشة', 'Full screen'), role: 'togglefullscreen' },
        ...(paths.isDev ? [{ label: 'DevTools', role: 'toggleDevTools' } as MenuItemConstructorOptions] : []),
      ],
    },
    ...(isMac ? [{ label: t('نافذة', 'Window'), role: 'windowMenu' } as MenuItemConstructorOptions] : []),
    {
      label: t('مساعدة', 'Help'),
      submenu: [
        { label: t('طريقة اللعب', 'How to play'), click: () => send('rules') },
        ...(isMac ? [] : [about]),
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/**
 * The ERP's native menu in the user's language; commands go to the ERP renderer.
 * Only installed while the ERP is the visible mode. Folder openers additionally
 * check `privateAllowed` so nothing opens while the workspace is veiled.
 */
export function buildErpMenu(win: BrowserWindow, locale: 'ar' | 'en', privateAllowed: () => boolean = () => true): void {
  const ar = locale === 'ar'
  const send = (command: MenuCommand) => () => { if (!win.isDestroyed()) win.webContents.send('menu:command', command) }
  const t = (a: string, e: string) => (ar ? a : e)
  const openFolder = (folder: () => string) => () => { if (privateAllowed()) void shell.openPath(folder()) }

  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [macAppMenu(ar)] : []),
    {
      label: t('ملف', 'File'),
      submenu: [
        { label: t('مستند جديد', 'New document'), accelerator: 'F2', click: send('new-document') },
        { label: t('طباعة', 'Print'), accelerator: 'CmdOrCtrl+P', click: send('print') },
        { type: 'separator' },
        // Cmd/Ctrl+Shift+O is reserved for switching; Switch company moved to C.
        { label: t('تبديل الشركة', 'Switch company'), accelerator: 'CmdOrCtrl+Shift+C', click: send('switch-company') },
        { label: t('نسخة احتياطية الآن', 'Back up now'), accelerator: 'CmdOrCtrl+Shift+B', click: send('backup-now') },
        { label: t('قفل الشاشة', 'Lock screen'), accelerator: 'CmdOrCtrl+L', click: send('lock') },
        { type: 'separator' },
        { label: t('التفضيلات', 'Preferences'), accelerator: 'CmdOrCtrl+,', click: send('preferences') },
        ...(isMac ? [] : [{ type: 'separator' } as MenuItemConstructorOptions, { label: t('خروج', 'Quit'), role: 'quit' } as MenuItemConstructorOptions]),
      ],
    },
    {
      label: t('تحرير', 'Edit'),
      submenu: [
        { label: t('تراجع', 'Undo'), role: 'undo' },
        { label: t('إعادة', 'Redo'), role: 'redo' },
        { type: 'separator' },
        { label: t('قص', 'Cut'), role: 'cut' },
        { label: t('نسخ', 'Copy'), role: 'copy' },
        { label: t('لصق', 'Paste'), role: 'paste' },
        { label: t('تحديد الكل', 'Select all'), role: 'selectAll' },
        { type: 'separator' },
        { label: t('البحث السريع', 'Command palette'), accelerator: 'CmdOrCtrl+K', click: send('command-palette') },
      ],
    },
    {
      label: t('عرض', 'View'),
      submenu: [
        { label: t('إعادة تحميل', 'Reload'), role: 'reload' },
        { label: t('تكبير', 'Zoom in'), role: 'zoomIn' },
        { label: t('تصغير', 'Zoom out'), role: 'zoomOut' },
        { label: t('الحجم الطبيعي', 'Actual size'), role: 'resetZoom' },
        { type: 'separator' },
        { label: t('ملء الشاشة', 'Full screen'), role: 'togglefullscreen' },
        ...(paths.isDev ? [{ label: 'DevTools', role: 'toggleDevTools' } as MenuItemConstructorOptions] : []),
      ],
    },
    ...(isMac ? [{ label: t('نافذة', 'Window'), role: 'windowMenu' } as MenuItemConstructorOptions] : []),
    {
      label: t('مساعدة', 'Help'),
      submenu: [
        { label: t('حول البرنامج', `About ${BRAND.name}`), click: send('about') },
        { label: t('مجلد السجلات', 'Open logs folder'), click: openFolder(() => paths.logs()) },
        { label: t('مجلد البيانات', 'Open data folder'), click: openFolder(() => paths.userData()) },
        { type: 'separator' },
        { label: `${BRAND.name} ${app.getVersion()}`, enabled: false },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
