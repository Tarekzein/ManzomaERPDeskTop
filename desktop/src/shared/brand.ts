/** Product identity in one place so the app can be rebranded without code changes. */
export const BRAND = {
  name: 'ManzomaERP Desktop',
  nameAr: 'منظومة ERP',
  shortName: 'ManzomaERP',
  vendor: 'ManzomaTech',
  website: 'https://manzomatech.com',
  /** Folder under the OS app-data directory. Keep it fixed when rebranding: company files live there. */
  dataFolder: 'manzoma-erp-desktop',
} as const

/**
 * The internal Electron app name (`app.setName`). Keep it fixed when rebranding:
 * on macOS, safeStorage encrypts with a Keychain item named "<this> Safe Storage",
 * so changing it makes every stored secret unreadable — the device identity,
 * sign-in tokens and each local company's encryption key. The public name shown
 * by the OS comes from the packaged bundle (productName), not from this.
 */
export const STORAGE_APP_NAME = 'ManzomaERP Desktop'

/**
 * Public arcade identity. This is what the operating system shows: application
 * and executable names, window titles, Dock/taskbar, launchers and installers.
 * It intentionally does not replace {@link BRAND}, which still names the business
 * software itself (settings "About", business documents) and the browser ERP.
 */
export const ARCADE = {
  name: 'XO Arcade',
  nameAr: 'إكس أو أركيد',
  /** Private npm package name is kept stable; this is the public product name. */
  productName: 'XO Arcade',
  tagline: 'Tic-Tac-Toe',
  taglineAr: 'إكس أو',
} as const
