import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { backend } from './backend'
import { reserveCompanyDirectory } from './companyDirectory'
import { licensing } from './licensing'
import { paths } from './paths'
import { store } from './store'
import type { CompanyProfile, StarterStatus } from '../shared/types'

/**
 * A customer build can carry its own company, and optionally its activation key,
 * in resources/starter. The first start activates this computer and imports that
 * company. Ordinary builds have no such folder and none of this runs.
 */
interface Starter { name: string; activationKey?: string }
/** Survives a crash or power cut: `id` is ours to clean up and import again until `done`. */
interface Journal { id?: string; done?: boolean }

const folder = () => paths.starter()
const journalPath = () => join(paths.userData(), 'starter-company.json')

function starter(): Starter | null {
  const file = join(folder(), 'starter.json')
  if (!folder() || !existsSync(file) || !existsSync(join(folder(), 'company.zip'))) return null
  const data = JSON.parse(readFileSync(file, 'utf8')) as Starter
  if (typeof data.name !== 'string' || !data.name.trim()) throw new Error('The company package in this build is damaged.')
  return data
}
function journal(): Journal {
  try { return JSON.parse(readFileSync(journalPath(), 'utf8')) as Journal } catch { return {} }
}
function record(value: Journal): void {
  writeFileSync(journalPath() + '.tmp', JSON.stringify(value), { mode: 0o600 })
  renameSync(journalPath() + '.tmp', journalPath())
}

export const starterCompany = {
  status(): StarterStatus {
    const source = starter(), state = journal()
    // A finished import always has a shortcut; note it now so removing the shortcut later never imports (and clears) again.
    if (!state.done && state.id && store.profile(state.id)) record({ ...state, done: true })
    // Never touch a computer that already has a company.
    if (!source || state.done || store.profiles().length) return { pending: false }
    const automatic = licensing.portable()
    return { pending: true, name: source.name, canActivate: automatic || Boolean(source.activationKey), started: Boolean(state.id), ...(automatic ? { automatic } : {}) }
  },
  /** This computer will join the office network or use another company instead. */
  skip(): void { record({ ...journal(), done: true }) },
  setUp,
}

async function setUp(): Promise<CompanyProfile> {
  const source = starter()
  if (!source || !starterCompany.status().pending) throw new Error('This company is already set up on this computer.')
  if (!licensing.status().valid) {
    if (!source.activationKey) throw new Error('Connect to the internet and activate this device first.')
    await licensing.activate('', source.activationKey)
  }
  // The shortcut is written only after a complete import, so a folder without one is our own unfinished attempt.
  const unfinished = journal().id
  if (unfinished && /^[a-f0-9-]{36}$/i.test(unfinished)) rmSync(join(paths.userData(), 'companies', unfinished), { recursive: true, force: true })
  const id = await licensing.reserveLocalCompanyId() ?? unfinished ?? randomUUID()
  record({ id })
  const reservation = reserveCompanyDirectory(paths.userData(), id)
  const profile: CompanyProfile = { id, name: source.name.trim().slice(0, 120), mode: 'local', createdAt: new Date().toISOString() }
  try {
    await backend.stop()
    await backend.importCompany(profile, join(folder(), 'company.zip'))
  } catch (error) {
    try { reservation.discard() } catch { /* The next attempt clears it. */ }
    throw error
  }
  store.upsertProfile(profile)
  record({ id, done: true })
  void licensing.syncLocalCompanies(true).catch(() => undefined)
  return profile
}
