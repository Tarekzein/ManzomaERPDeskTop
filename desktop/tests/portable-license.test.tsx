import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyPortable, type PortableClaims } from '../src/main/licenseCrypto'

const fixture = vi.hoisted(() => ({ root: '', profiles: [] as import('../src/shared/types').CompanyProfile[] }))
vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => fixture.root, getVersion: () => '1.0.0' }, safeStorage: {} }))
vi.mock('../src/main/paths', () => ({ paths: { isDev: true, userData: () => join(fixture.root, 'profile'), starter: () => join(fixture.root, 'starter') } }))
vi.mock('../src/main/store', () => ({ store: { prefs: () => ({ locale: 'en' }), profiles: () => fixture.profiles, profile: (id: string) => fixture.profiles.find(p => p.id === id), upsertProfile: (p: import('../src/shared/types').CompanyProfile) => { fixture.profiles.push(p); return p } } }))
import { licensing } from '../src/main/licensing'

const key = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { format: 'pem', type: 'spki' }, privateKeyEncoding: { format: 'pem', type: 'pkcs8' } })
const issuer = key(), stranger = key()
const company = { id: '0b3f9a52-8c1d-4e0f-9a7b-2f6d5c4e3a21', name: 'وتر تك' }
const now = Math.floor(Date.now() / 1000)
const grant: PortableClaims = { v: 1, kind: 'portable', issuer: 'https://erp.test', license_id: 'fixture', customer_name: 'وتر تك', status: 'active', mode: 'offline', company, issued_at: now, expires_at: now + 86400 }
const seal = (claims: object, privateKey = issuer.privateKey) => { const payload = Buffer.from(JSON.stringify(claims)).toString('base64url'); return { payload, signature: sign('RSA-SHA256', Buffer.from(payload), privateKey).toString('base64url') } }

beforeAll(() => {
  fixture.root = mkdtempSync(join(tmpdir(), 'manzoma-portable-'))
  mkdirSync(join(fixture.root, 'resources')); mkdirSync(join(fixture.root, 'starter'))
  writeFileSync(join(fixture.root, 'resources/license-public-key.pem'), issuer.publicKey)
  writeFileSync(join(fixture.root, 'starter/license.json'), JSON.stringify(seal(grant)))
})
afterAll(() => rmSync(fixture.root, { recursive: true, force: true }))

describe('Single-computer copy licensed without activation', () => {
  it('accepts only a signed, unexpired grant for one company, never a device certificate', () => {
    expect(verifyPortable(seal(grant), [issuer.publicKey])).toEqual(grant)
    expect(() => verifyPortable(seal(grant, stranger.privateKey), [issuer.publicKey])).toThrow('signature')
    expect(() => verifyPortable(seal({ ...grant, expires_at: now - 1 }), [issuer.publicKey])).toThrow('expired')
    const { kind: _kind, ...deviceStyle } = grant
    expect(() => verifyPortable(seal({ ...deviceStyle, device_id: 'x', machine_hash: 'y' }), [issuer.publicKey])).toThrow('invalid')
    expect(() => verifyPortable(seal({ ...grant, company: { id: '../other', name: 'x' } }), [issuer.publicKey])).toThrow('invalid')
  })

  it('is valid on any computer with no activation, for its own company only', async () => {
    const status = licensing.status()
    expect(status).toMatchObject({ valid: true, portable: true, customerName: 'وتر تك', assignment: { id: company.id } })
    expect(() => licensing.assertVerified()).not.toThrow()
    await expect(licensing.activate('', 'MZ1.x')).rejects.toThrow('already licensed')
    expect(await licensing.reserveLocalCompanyId()).toBe(company.id)
    const own = { id: company.id, name: company.name, mode: 'local' as const, createdAt: '' }
    await expect(licensing.open(own)).resolves.toBeUndefined()
    expect(licensing.headers(own, 'GET', '/api/parties')).toEqual({})
    await expect(licensing.open({ ...own, id: 'f3ae472c-1063-4f7a-98e8-806006f51111' })).rejects.toThrow('this computer only')
    await expect(licensing.joinLan('MZLAN1.x')).rejects.toThrow('this computer only')
    expect(() => licensing.invitation('https://lan', own, 'x')).toThrow('this computer only')
    expect(licensing.localEnvironment(company.id)).toMatchObject({ ERP_LICENSE_ENFORCE: 'true', ERP_LICENSE_COMPANY_ID: company.id, ERP_OFFLINE_CERTIFICATE: join(fixture.root, 'starter/license.json') })
    // One company: once it is on this computer, no second one.
    mkdirSync(join(fixture.root, 'profile/companies', company.id), { recursive: true })
    writeFileSync(join(fixture.root, 'profile/companies', company.id, 'company.sqlite'), '')
    expect(() => licensing.newCompanyId()).toThrow('only one company')
    licensing.restoreCompanyShortcut()
    expect(fixture.profiles).toMatchObject([{ id: company.id, mode: 'local' }])
  })
})
