import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ID = '11111111-2222-4333-8444-555555555555'
const state = vi.hoisted(() => ({ userData: '', profiles: [] as { id: string }[], valid: false, importing: async (_id: string) => {}, activations: [] as string[] }))
vi.mock('electron', () => ({ app: { isPackaged: false } }))
vi.mock('../src/main/paths', () => ({ paths: { userData: () => state.userData, starter: () => process.env.ERP_STARTER_DIR ?? '' } }))
vi.mock('../src/main/store', () => ({ store: {
  profiles: () => state.profiles, profile: (id: string) => state.profiles.find(p => p.id === id), upsertProfile: (p: { id: string }) => { state.profiles.push(p); return p },
} }))
vi.mock('../src/main/licensing', () => ({ licensing: {
  status: () => ({ valid: state.valid }), portable: () => false, syncLocalCompanies: async () => undefined,
  activate: async (_server: string, key: string) => { state.activations.push(key); state.valid = true },
  // Same rule as the real one: an existing folder means the slot is used.
  reserveLocalCompanyId: async () => { if (existsSync(join(state.userData, 'companies', ID))) throw new Error('Each device can use only one company.'); return ID },
} }))
vi.mock('../src/main/backend', () => ({ backend: { stop: async () => undefined, importCompany: async (p: { id: string }) => {
  writeFileSync(join(state.userData, 'companies', p.id, 'company.sqlite'), 'partial')
  await state.importing(p.id)
} } }))
import { starterCompany } from '../src/main/starterCompany'

const database = () => join(state.userData, 'companies', ID, 'company.sqlite')
let root = ''
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'starter-'))
  Object.assign(state, { userData: join(root, 'data'), profiles: [], valid: false, activations: [], importing: async () => {} })
  mkdirSync(state.userData); mkdirSync(join(root, 'starter'))
  writeFileSync(join(root, 'starter/company.zip'), 'zip')
  writeFileSync(join(root, 'starter/starter.json'), JSON.stringify({ name: 'شركة', activationKey: 'MZ1.key' }))
  process.env.ERP_STARTER_DIR = join(root, 'starter')
})
afterEach(() => { delete process.env.ERP_STARTER_DIR; rmSync(root, { recursive: true, force: true }) })

describe('Company shipped inside a customer build', () => {
  it('does nothing in an ordinary build', async () => {
    delete process.env.ERP_STARTER_DIR
    expect(starterCompany.status()).toEqual({ pending: false })
    await expect(starterCompany.setUp()).rejects.toThrow()
  })

  it('activates, imports once, and never runs again even after the shortcut is removed', async () => {
    expect(starterCompany.status()).toEqual({ pending: true, name: 'شركة', canActivate: true, started: false })
    expect(await starterCompany.setUp()).toMatchObject({ id: ID, name: 'شركة', mode: 'local' })
    expect(state.activations).toEqual(['MZ1.key'])
    state.profiles = []
    expect(starterCompany.status().pending).toBe(false)
    await expect(starterCompany.setUp()).rejects.toThrow()
    expect(existsSync(database())).toBe(true)
  })

  it('cleans up a failed import and succeeds on the next attempt without activating twice', async () => {
    state.importing = async () => { throw new Error('disk full') }
    await expect(starterCompany.setUp()).rejects.toThrow('disk full')
    expect(existsSync(database())).toBe(false)
    expect(starterCompany.status().pending).toBe(true)
    state.importing = async () => {}
    await starterCompany.setUp()
    expect(state.activations).toHaveLength(1)
  })

  it('continues after the program was closed in the middle of the import', async () => {
    mkdirSync(join(state.userData, 'companies', ID), { recursive: true })
    writeFileSync(database(), 'half written')
    writeFileSync(join(state.userData, 'starter-company.json'), JSON.stringify({ id: ID }))
    state.valid = true
    expect(starterCompany.status().started).toBe(true)
    await starterCompany.setUp()
    expect(readFileSync(database(), 'utf8')).toBe('partial')
    expect(state.profiles).toHaveLength(1)
  })

  it('keeps a finished company when the program closed just before noting it', async () => {
    mkdirSync(join(state.userData, 'companies', ID), { recursive: true })
    writeFileSync(database(), 'real work')
    writeFileSync(join(state.userData, 'starter-company.json'), JSON.stringify({ id: ID }))
    state.profiles = [{ id: ID }]
    expect(starterCompany.status().pending).toBe(false)
    state.profiles = []
    expect(starterCompany.status().pending).toBe(false)
    await expect(starterCompany.setUp()).rejects.toThrow()
    expect(readFileSync(database(), 'utf8')).toBe('real work')
  })

  it('leaves a computer alone when it already has a company or was skipped', () => {
    state.profiles = [{ id: 'other' }]
    expect(starterCompany.status().pending).toBe(false)
    state.profiles = []
    starterCompany.skip()
    expect(starterCompany.status().pending).toBe(false)
  })
})
