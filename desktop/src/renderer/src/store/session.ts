import { create } from 'zustand'
import type { CompanyProfile } from '@shared/types'
import { api, ApiError, configureApi } from '@/lib/api'
import { platform } from '@/lib/platform'
import { queryClient } from '@/lib/query'
import { usePrivacy } from '@/store/privacy'

export interface SessionUser {
  id: number
  name: string
  username: string
  email?: string | null
  locale: 'ar' | 'en'
  branch_id: number | null
  branch?: { id: number; name: string; name_en?: string | null } | null
  default_warehouse_id: number | null
  default_cash_account_id: number | null
  max_discount_percent: string | null
  is_salesperson: boolean
  roles: string[]
  is_admin: boolean
  permissions: string[]
}

export interface Lookups {
  settings: Record<string, any>
  branches: any[]
  warehouses: any[]
  cash_accounts: any[]
  tax_rates: any[]
  units: any[]
  categories: any[]
  brands: any[]
  price_lists: any[]
  cost_centers: any[]
  users: any[]
  technicians?: { id: number; name: string }[]
  crm_stages: any[]
  crm_sources: any[]
  crm_lost_reasons: any[]
  tags: any[]
}

/** 'unavailable': a browser company link that cannot be opened (unknown, unlicensed, being moved). */
type Phase = 'pick' | 'opening' | 'login' | 'ready' | 'locked' | 'unavailable'

interface SessionState {
  phase: Phase
  profile: CompanyProfile | null
  baseUrl: string | null
  company?: string
  info: any | null
  user: SessionUser | null
  lookups: Lookups | null
  error: string | null
  errorCode?: string
  /** True when signed in through a production browser session (cookie + CSRF). */
  browser: boolean
  open(profile: CompanyProfile): Promise<void>
  openBrowser(slug: string): Promise<void>
  close(): Promise<void>
  login(username: string, password: string): Promise<void>
  logout(): Promise<void>
  lock(): void
  unlock(password: string): Promise<void>
  refreshLookups(): Promise<void>
  refreshUser(): Promise<void>
}

export const useSession = create<SessionState>((set, get) => ({
  phase: 'pick',
  profile: null,
  baseUrl: null,
  info: null,
  user: null,
  lookups: null,
  error: null,
  browser: false,

  async openBrowser(slug) {
    const baseUrl = `${location.origin}/app/${slug}`
    const profile: CompanyProfile = { id: `web:${slug}`, name: slug, mode: 'server', serverUrl: location.origin, company: slug, createdAt: new Date().toISOString() }
    set({ phase: 'opening', error: null, errorCode: undefined, profile, browser: true })
    queryClient.clear()
    configureApi({
      baseUrl, mode: 'browser', company: undefined, token: null, csrf: null,
      // Expired or invalidated sessions return to this company's login; nothing is queued.
      onUnauthorized: () => { configureApi({ csrf: null }); queryClient.clear(); if (get().phase !== 'login') set({ phase: 'login', user: null, lookups: null }) },
    })
    try {
      const boot = await api.get('/browser/bootstrap')
      const name = boot.company?.name || slug
      set({ baseUrl, company: slug, info: { installed: true, multi_company: true, version: boot.version, company: boot.company }, profile: { ...profile, name } })
      const session = await api.get('/browser/session')
      if (session.authenticated) {
        configureApi({ csrf: session.csrf })
        set({ user: session.user })
        await get().refreshLookups()
        set({ phase: 'ready' })
        return
      }
      set({ phase: 'login' })
    } catch (e) {
      set({ phase: 'unavailable', error: e instanceof Error ? e.message : String(e), errorCode: e instanceof ApiError ? e.code : undefined })
    }
  },

  async open(profile) {
    set({ phase: 'opening', error: null, profile })
    try {
      const result = await platform.profiles.open(profile.id)
      // An expired session (also from the idle lock or the privacy gate) offers the normal sign-in path.
      configureApi({ baseUrl: result.baseUrl, company: result.company, token: null, mode: 'desktop', csrf: null, onUnauthorized: () => (get().phase === 'ready' || get().phase === 'locked') && set({ phase: 'login', user: null }) })
      const info = await api.get('/system/info')
      // The main process may replace a local/LAN profile with its online company after a move.
      set({ baseUrl: result.baseUrl, company: result.company, info, profile: result.profile })
      // Resume a remembered session when the token is still valid.
      const token = await platform.auth.getToken(profile.id)
      if (token) {
        configureApi({ token })
        try {
          const me = await api.get('/auth/me')
          set({ user: me.user })
          await get().refreshLookups()
          // A remembered token never bypasses the password on desktop: conceal
          // first, then mount the workspace behind the gate.
          usePrivacy.getState().sessionRestored()
          set({ phase: 'ready' })
          return
        } catch {
          await platform.auth.clearToken(profile.id)
          configureApi({ token: null })
        }
      }
      set({ phase: 'login' })
    } catch (e) {
      set({ phase: 'pick', error: e instanceof Error ? e.message : String(e) })
    }
  },

  async close() {
    if (get().browser) {
      // Switching companies in a browser opens the company chooser; other tabs keep their own sessions.
      queryClient.clear()
      location.assign('/app')
      return
    }
    await platform.profiles.close()
    configureApi({ token: null, baseUrl: '' })
    queryClient.clear()
    set({ phase: 'pick', profile: null, user: null, lookups: null, baseUrl: null, info: null })
  },

  async login(username, password) {
    const { profile } = get()
    if (get().browser) {
      const result = await api.post('/browser/login', { username, password })
      configureApi({ csrf: result.csrf })
      queryClient.clear()
      set({ user: result.user })
      await get().refreshLookups()
      set({ phase: 'ready', error: null })
      return
    }
    // A login that was in flight when the user switched to the game must not
    // expose the workspace when it completes later.
    const startRevision = usePrivacy.getState().revision
    const result = await api.post('/auth/login', { username, password, device_name: `desktop:${navigator.platform}` })
    configureApi({ token: result.token })
    if (profile) await platform.auth.setToken(profile.id, result.token)
    set({ user: result.user })
    await get().refreshLookups()
    usePrivacy.getState().loginCompleted(startRevision)
    set({ phase: 'ready', error: null })
  },

  async logout() {
    const { profile } = get()
    if (get().browser) {
      try { await api.post('/browser/logout') } catch { /* already signed out */ }
      configureApi({ csrf: null })
      queryClient.clear()
      set({ phase: 'login', user: null, lookups: null })
      return
    }
    try {
      await api.post('/auth/logout')
    } catch {
      // already signed out
    }
    if (profile) await platform.auth.clearToken(profile.id)
    configureApi({ token: null })
    queryClient.clear()
    set({ phase: 'login', user: null, lookups: null })
  },

  lock() {
    if (get().phase === 'ready') set({ phase: 'locked' })
  },

  async unlock(password) {
    await api.post('/auth/verify-password', { password })
    set({ phase: 'ready' })
  },

  async refreshLookups() {
    const lookups = await api.get<Lookups>('/lookups')
    set({ lookups })
  },

  async refreshUser() {
    const me = await api.get('/auth/me')
    set({ user: me.user })
  },
}))

export function can(permission: string): boolean {
  const user = useSession.getState().user
  return Boolean(user && (user.is_admin || user.permissions.includes(permission)))
}

export function useCan(): (permission: string | string[]) => boolean {
  const user = useSession((s) => s.user)
  return (permission) => {
    if (!user) return false
    if (user.is_admin) return true
    const list = Array.isArray(permission) ? permission : [permission]
    return list.some((p) => user.permissions.includes(p))
  }
}

export function setting<T = any>(key: string, fallback?: T): T {
  const value = useSession.getState().lookups?.settings?.[key]
  return (value === undefined || value === null ? fallback : value) as T
}

export function currency(): string {
  return setting('company.currency', 'EGP')
}
