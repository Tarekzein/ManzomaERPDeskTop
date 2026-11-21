import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ARCADE, BRAND, STORAGE_APP_NAME } from '../src/shared/brand'

/**
 * Rebranding must never change where secrets and data live. On macOS the
 * safeStorage Keychain item is "<app name> Safe Storage"; renaming the app made
 * every existing token, device identity and company key undecryptable.
 */
describe('storage identity survives rebranding', () => {
  it('keeps the original internal app name, independent of the public name', () => {
    expect(STORAGE_APP_NAME).toBe('ManzomaERP Desktop')
    expect(STORAGE_APP_NAME).not.toBe(ARCADE.name)
  })
  it('keeps the original data folder', () => {
    expect(BRAND.dataFolder).toBe('manzoma-erp-desktop')
  })
  it('the main process sets the storage name, never the display name', () => {
    const main = readFileSync(resolve(__dirname, '../src/main/index.ts'), 'utf8')
    expect(main).toContain('app.setName(STORAGE_APP_NAME)')
    expect(main).not.toMatch(/app\.setName\(\s*ARCADE/)
  })
})
