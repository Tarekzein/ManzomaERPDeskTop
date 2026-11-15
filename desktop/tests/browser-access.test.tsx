import { afterEach, describe, expect, it, vi } from 'vitest'
const { signed } = vi.hoisted(() => ({ signed: vi.fn(async () => ({ 'X-Device-Signature': 'desktop-only' })) }))
vi.mock('../src/renderer/src/lib/platform', () => ({ platform: { licensing: { headers: signed } }, browserCompanySlug: (path: string) => /^\/app\/([a-z0-9_]{2,40})(?:\/|$)/.exec(path)?.[1] ?? null }))
import { api, configureApi } from '../src/renderer/src/lib/api'
import { parseCompanyEntry } from '../src/renderer/src/features/boot/BrowserEntry'
afterEach(() => { vi.unstubAllGlobals(); signed.mockClear() })

describe('production browser API mode', () => {
  it('uses the same-origin session cookie, sends CSRF only on writes and never sends desktop credentials', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"ok":true}', { status: 200 }) }))
    configureApi({ baseUrl: 'https://erp.example.test/app/company_ab', mode: 'browser', csrf: 'csrf-token', token: 'must-not-be-sent', company: 'other', locale: 'en' })
    await api.get('/lookups')
    await api.post('/parties', { name: 'x' })
    const [read, write] = calls
    expect(read.url).toBe('https://erp.example.test/app/company_ab/api/lookups')
    expect(read.init.credentials).toBe('same-origin')
    const readHeaders = read.init.headers as Record<string, string>
    const writeHeaders = write.init.headers as Record<string, string>
    expect(readHeaders['X-CSRF-Token']).toBeUndefined()
    expect(writeHeaders['X-CSRF-Token']).toBe('csrf-token')
    expect(writeHeaders['X-Requested-With']).toBe('XMLHttpRequest')
    for (const headers of [readHeaders, writeHeaders]) {
      expect(headers.Authorization).toBeUndefined()
      expect(headers['X-Company']).toBeUndefined()
      expect(headers['X-Device-Signature']).toBeUndefined()
    }
    expect(signed).not.toHaveBeenCalled()
  })

  it('returns to login on an expired session or rejected CSRF token without retrying the write', async () => {
    const unauthorized = vi.fn()
    configureApi({ baseUrl: 'https://erp.example.test/app/company_ab', mode: 'browser', csrf: 'csrf-token', onUnauthorized: unauthorized, locale: 'en' })
    const fetch = vi.fn(async () => new Response(JSON.stringify({ message: 'expired', code: 'csrf_mismatch' }), { status: 419 }))
    vi.stubGlobal('fetch', fetch)
    await expect(api.post('/vouchers', { amount: 10 })).rejects.toMatchObject({ status: 419 })
    expect(unauthorized).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('desktop mode keeps bearer tokens, company headers and device signatures', async () => {
    let headers: Record<string, string> = {}
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { headers = init.headers as Record<string, string>; return new Response('{}', { status: 200 }) }))
    configureApi({ baseUrl: 'https://erp.example.test', mode: 'desktop', token: 'token', company: 'company_ab', csrf: null })
    await api.get('/auth/me')
    expect(headers.Authorization).toBe('Bearer token')
    expect(headers['X-Company']).toBe('company_ab')
    expect(headers['X-Device-Signature']).toBe('desktop-only')
  })
})

describe('company code entry', () => {
  it('accepts a company code or link and nothing else', () => {
    expect(parseCompanyEntry('company_ab12')).toBe('company_ab12')
    expect(parseCompanyEntry('  COMPANY_AB12 ')).toBe('company_ab12')
    expect(parseCompanyEntry('https://erp.example.test/app/company_ab12/sales')).toBe('company_ab12')
    expect(parseCompanyEntry('/app/default')).toBe('default')
    expect(parseCompanyEntry('https://erp.example.test/control')).toBeNull()
    expect(parseCompanyEntry('../../etc/passwd')).toBeNull()
    expect(parseCompanyEntry('')).toBeNull()
  })
})
