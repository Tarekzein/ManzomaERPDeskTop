import type { CompanyProfile, DesktopPreferences, ErpBridge, MenuCommand, RuntimeCapabilities } from '@shared/types'
import { serverSettings } from '@shared/serverSettings'

declare global {
  interface Window {
    erp?: ErpBridge
  }
}
declare const __ERP_WEB__: boolean | undefined

export const isDesktop = typeof window !== 'undefined' && Boolean(window.erp)

/**
 * Production browser build (npm run build:web): the company comes from the
 * URL (/app/{slug}) and every request goes to this page's own HTTPS origin.
 */
export const isProductionWeb = !isDesktop && typeof __ERP_WEB__ !== 'undefined' && Boolean(__ERP_WEB__)

/** Company slug of a production browser URL: /app/{slug}/... */
export function browserCompanySlug(path = typeof location === 'undefined' ? '' : location.pathname): string | null {
  const match = /^\/app\/([a-z0-9_]{2,40})(?:\/|$)/.exec(path)
  return match ? match[1] : null
}

const PREFS_KEY = 'erp.prefs'
const memoryDrafts = new Map<string, string>()
const memoryTokens = new Map<string, string>()
const PROFILES_KEY = 'erp.profiles'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage unavailable
  }
}

/** Recoverable browser drafts in IndexedDB. Keys already carry server, company and user. */
const draftStore = (() => {
  let opening: Promise<IDBDatabase> | null = null
  const open = () => {
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB unavailable'))
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('manzoma-drafts', 1)
      request.onupgradeneeded = () => { request.result.createObjectStore('drafts') }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => { opening = null; reject(request.error ?? new Error('IndexedDB unavailable')) }
      request.onblocked = () => { opening = null; reject(new Error('IndexedDB blocked')) }
    })
    return opening
  }
  const run = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T> => {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction('drafts', mode)
      const request = action(tx.objectStore('drafts'))
      tx.oncomplete = () => resolve(request.result as T)
      tx.onerror = () => reject(tx.error ?? request.error ?? new Error('Draft storage failed'))
      tx.onabort = () => reject(tx.error ?? new Error('Draft storage failed'))
    })
  }
  const validKey = (key: string) => { if (typeof key !== 'string' || key.length > 500) throw new Error('Invalid draft key') }
  return {
    async get(key: string): Promise<unknown | null> {
      validKey(key)
      const current = memoryDrafts.get(key)
      if (current) return JSON.parse(current)
      try {
        const stored = await run<string | undefined>('readonly', (store) => store.get(key))
        return stored ? JSON.parse(stored) : null
      } catch { return null }
    },
    async set(key: string, value: unknown): Promise<{ persisted: boolean }> {
      validKey(key)
      // Never keep credentials in browser storage.
      const json = JSON.stringify(value, (name, item) => /password|token|secret|csrf/i.test(name) ? undefined : item)
      if (json.length > 2 * 1024 * 1024) throw new Error('Draft exceeds size limit')
      memoryDrafts.set(key, json)
      try { await run('readwrite', (store) => store.put(json, key)); return { persisted: true } }
      catch { return { persisted: false } }
    },
    async remove(key: string): Promise<void> {
      validKey(key)
      memoryDrafts.delete(key)
      try { await run('readwrite', (store) => store.delete(key)) } catch { /* nothing stored */ }
    },
  }
})()

const defaultPrefs: DesktopPreferences = {
  locale: 'ar',
  theme: 'light',
  printers: {},
  silentReceipt: false,
  receiptCopies: 1,
  autoBackup: { enabled: true, keep: 20, onExit: true },
  zoom: 1,
}

/**
 * Browser fallback so the same UI runs in a normal browser against a server
 * backend (development, end-to-end tests). Local company files need the
 * desktop app.
 */
function webBridge(): ErpBridge {
  const devUrl = (import.meta.env.VITE_API_URL as string | undefined) || serverSettings.serverUrl
  const profiles = (): CompanyProfile[] => {
    const list = read<CompanyProfile[]>(PROFILES_KEY, [])
    if (list.length === 0 && devUrl) {
      const seed: CompanyProfile = { id: 'web-default', name: 'الخادم', mode: 'server', serverUrl: devUrl, createdAt: new Date().toISOString() }
      write(PROFILES_KEY, [seed])
      return [seed]
    }
    return list
  }
  const notDesktop = () => Promise.reject(new Error('Available in the desktop app.'))
  const printIframe = (html: string) =>
    new Promise<{ ok: boolean }>((resolve) => {
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0;inset-inline-start:-9999px'
      frame.srcdoc = html
      frame.onload = () => {
        setTimeout(() => {
          frame.contentWindow?.focus()
          frame.contentWindow?.print()
          setTimeout(() => frame.remove(), 1000)
          resolve({ ok: true })
        }, 300)
      }
      document.body.appendChild(frame)
    })
  const download = (name: string, content: string, encoding?: string) => {
    const bytes = encoding === 'base64' ? Uint8Array.from(atob(content), (c) => c.charCodeAt(0)) : new TextEncoder().encode(content)
    const url = URL.createObjectURL(new Blob([bytes]))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const capabilities: RuntimeCapabilities = {
    runtime: 'browser', deviceLicensing: false, localCompanies: false, lanHosting: false, printerSelection: false, silentPrinting: false,
    directPdf: false, nativeBackup: false, fileSystemAccess: false, editableServer: !isProductionWeb, drafts: typeof indexedDB === 'undefined' ? 'memory' : 'indexeddb', companyConversion: false,
  }
  return {
    isDesktop: false,
    capabilities,
    conversion: { preflight: notDesktop, start: notDesktop, status: async () => null, commit: notDesktop, cancel: notDesktop, onProgress: () => () => undefined },
    lan: {status:async()=>({enabled:false,urls:[],port:9443}),configure:notDesktop,invitation:notDesktop},
    // Browsers never hold a device certificate. The server checks the company's online license on every
    // request; only the development renderer (no production build flag) skips the desktop license gate.
    licensing: {
      status: async () => isProductionWeb
        ? { required: true, valid: false, error: 'Device activation is part of the desktop application. Browser access is checked by the server for your company.' }
        : { required: false, valid: true },
      request: notDesktop, activate: notDesktop, import: notDesktop, refresh: notDesktop, headers: async () => ({}),
    },
    app: {
      info: async () => ({ version: 'web', platform: navigator.platform, isDev: !isProductionWeb, userData: '', electron: '' }),
      diagnostics: async () => ({ platform: 'browser', userAgent: navigator.userAgent }),
      quit: async () => window.close(),
    },
    profiles: {
      list: async () => profiles(),
      joinLan: notDesktop,
      starterStatus: async () => ({ pending: false }),
      starterSetUp: notDesktop,
      starterSkip: notDesktop,
      saveServer: async (p) => {
        const list = profiles()
        const profile: CompanyProfile = { id: p.id ?? crypto.randomUUID(), name: p.name, mode: 'server', serverUrl: (p.serverUrl ?? '').replace(/\/+$/, ''), company: p.company, createdAt: new Date().toISOString() }
        write(PROFILES_KEY, [...list.filter((x) => x.id !== profile.id), profile])
        return profile
      },
      remove: async (id) => write(PROFILES_KEY, profiles().filter((p) => p.id !== id)),
      createLocal: notDesktop,
      createServer: notDesktop,
      importLocal: notDesktop,
      open: async (id) => {
        const profile = profiles().find((p) => p.id === id)
        if (!profile) throw new Error('Unknown company')
        return { profile, baseUrl: profile.serverUrl!, company: profile.company }
      },
      close: async () => undefined,
      testServer: async (url) => {
        try {
          const r = await fetch(`${url.replace(/\/+$/, '')}/api/system/ping`)
          const companies = await fetch(`${url.replace(/\/+$/, '')}/api/system/companies`).then((x) => x.json()).catch(() => ({ data: [] }))
          return { ok: r.ok, companies: companies.data }
        } catch (e) {
          return { ok: false, message: String(e) }
        }
      },
    },
    backend: { status: async () => ({ profileId: null, state: 'running' }), logs: async () => '' },
    // Development bearer tokens stay in memory only; production browsers use HttpOnly session cookies.
    auth: {
      getToken: async (id) => memoryTokens.get(id) ?? null,
      setToken: async (id, token) => { memoryTokens.set(id, token) },
      clearToken: async (id) => { memoryTokens.delete(id) },
    },
    drafts: draftStore,
    print: {
      printers: async () => [],
      html: async (r) => printIframe(r.html),
      pdf: async (r) => printIframe(r.html),
    },
    backup: { exportTo: async () => ({ ok: false, error: 'Desktop only' }), restore: async () => ({ ok: false, error: 'Desktop only' }), openFolder: notDesktop },
    prefs: {
      get: async () => ({ ...defaultPrefs, ...read<Partial<DesktopPreferences>>(PREFS_KEY, {}) }),
      set: async (patch) => {
        const next = { ...defaultPrefs, ...read<Partial<DesktopPreferences>>(PREFS_KEY, {}), ...patch }
        write(PREFS_KEY, next)
        return next
      },
    },
    files: {
      save: async (r) => {
        download(r.defaultName, r.content, r.encoding)
        return { ok: true }
      },
      openText: () =>
        new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = '.csv,.txt'
          input.onchange = async () => {
            const file = input.files?.[0]
            resolve(file ? { ok: true, name: file.name, content: await file.text() } : { ok: false })
          }
          input.click()
        }),
    },
    shell: { openExternal: async (url) => void window.open(url, '_blank', 'noopener'), openLogs: async () => undefined },
    notify: async (title, body) => {
      if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body })
    },
    onMenu: () => () => undefined,
    onBackendExit: () => () => undefined,
    // Browsers have no game surface: privacy switching is a desktop-only feature.
    privacy: {
      state: async () => ({ revision: 0, veil: false }),
      returnToGame: async () => undefined,
      ready: async () => undefined,
      unlocked: async () => undefined,
      onPrepare: () => () => undefined,
      onHide: () => () => undefined,
      onQuitRequest: () => () => undefined,
    },
  }
}

export const platform: ErpBridge = (typeof window !== 'undefined' && window.erp) || webBridge()

/** Command bus fed by the native menu (desktop) or keyboard shortcuts (browser). */
type Listener = (command: MenuCommand) => void
const listeners = new Set<Listener>()
export const commands = {
  emit(command: MenuCommand) {
    listeners.forEach((l) => l(command))
  },
  on(listener: Listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
platform.onMenu((command) => commands.emit(command))

if (!isDesktop && typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    let command: MenuCommand | null = null
    if (e.key === 'F2') command = 'new-document'
    else if (mod && e.key.toLowerCase() === 'k') command = 'command-palette'
    else if (mod && e.key.toLowerCase() === 'p') command = 'print'
    else if (mod && e.key.toLowerCase() === 'l') command = 'lock'
    if (command) {
      e.preventDefault()
      commands.emit(command)
    }
  })
}
