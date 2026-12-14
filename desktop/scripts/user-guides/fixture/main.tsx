import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@/styles/app.css'
import { Shell } from '@/workspace/Shell'
import { PrintPreviewHost } from '@/features/print/PrintPreviewHost'
import { DialogHost } from '@/components/Dialogs'
import { LicenseGate } from '@/features/boot/LicenseGate'
import { CompanyPicker } from '@/features/boot/CompanyPicker'
import { Login } from '@/features/boot/Login'
import { PrivacyGate } from '@/workspace/PrivacyGate'
import { api, configureApi } from '@/lib/api'
import { commands } from '@/lib/platform'
import { queryClient } from '@/lib/query'
import { useSession } from '@/store/session'
import { usePrefs } from '@/store/prefs'
import { useSimple } from '@/store/simple'
import { usePrivacy } from '@/store/privacy'
import { navigate, useWorkspace } from '@/store/workspace'

const view = new URLSearchParams(location.search).get('view') || 'shell'
const company = { name: 'النيل لفلاتر المياه', name_en: 'Nile Water Filters' }
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()
const shown = (element: Element) => { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(element).visibility !== 'hidden' && !element.closest('[inert]') }
const dialogs = () => [...document.querySelectorAll('[role=dialog], dialog[open]')].filter(shown)
const scope = (where?: string): Element => {
  if (where === 'page') return document.body
  const open = dialogs()
  if (where !== 'screen' && open.length) return open[open.length - 1]
  return [...document.querySelectorAll('.workspace-screen.foreground')].filter(shown).at(-1) ?? document.body
}
const CONTROLS = 'button, a, summary, label.check, label.btn, [role=tab], [role=menuitem], [role=option], [role=radio]'
function find(text: string, where?: string, selector = CONTROLS): HTMLElement | undefined {
  if (text.startsWith('css:')) return [...scope(where).querySelectorAll<HTMLElement>(text.slice(4))].find(shown) ?? [...document.querySelectorAll<HTMLElement>(text.slice(4))].find(shown)
  const all = [...scope(where).querySelectorAll<HTMLElement>(selector)].filter(shown)
  const label = (e: Element) => [clean(e.textContent), clean(e.getAttribute('aria-label')), clean(e.getAttribute('title'))]
  return all.find((e) => label(e).includes(text)) ?? all.find((e) => label(e).some((l) => l.startsWith(text))) ?? all.find((e) => label(e).some((l) => l.includes(text)))
}
function field(label: string, where?: string): HTMLElement | undefined {
  const all = [...scope(where).querySelectorAll<HTMLElement>('label.field, .field')].filter((e) => e.closest('details:not([open])') || shown(e))
  const name = (e: Element) => clean(e.querySelector('span, legend')?.textContent)
  return all.find((e) => name(e).replace(/ \*$/, '') === label) ?? all.find((e) => name(e).startsWith(label))
}
async function until<T>(get: () => T | undefined | null | false, what: string, ms = 7000): Promise<T> {
  const end = Date.now() + ms
  for (;;) { const value = get(); if (value) return value; if (Date.now() > end) throw new Error('Not found: ' + what); await sleep(80) }
}
const setValue = (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) => {
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement : input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  Object.getOwnPropertyDescriptor(proto.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}
const guide = {
  async start(baseUrl: string, username: string, password: string, mode: 'local' | 'lan') {
    configureApi({ baseUrl, token: null, locale: 'ar' })
    const login = await api.post('/auth/login', { username, password, device_name: 'guide' })
    configureApi({ token: login.token })
    queryClient.clear()
    const lookups = await api.get('/lookups')
    useSession.setState({ phase: 'ready', baseUrl, user: login.user, lookups, profile: { id: 'guide', name: company.name, mode, serverUrl: baseUrl, createdAt: '' } as any, info: { company, version: '1.1.0', database: 'sqlite' } })
    await usePrefs.getState().load()
    usePrivacy.setState({ enabled: true, concealed: false } as any)
    ;(window as any).__show(true)
    this.reset(false)
    return { permissions: login.user.permissions, admin: login.user.is_admin }
  },
  reset(advanced: boolean) {
    this.unmark()
    const state = useWorkspace.getState()
    useWorkspace.setState({ tabs: state.tabs.map((tab) => ({ ...tab, dirty: false, savedDraft: false })), pending: null } as any)
    ;(window as any).__guide.drafts.clear()
    localStorage.clear()
    useSimple.setState({ advanced })
    useWorkspace.getState().init('guide:' + Math.random())
  },
  go(path: string) { useWorkspace.setState({ tabs: useWorkspace.getState().tabs.map((tab) => ({ ...tab, dirty: false })), pending: null } as any); navigate(path, { origin: 'global' }) },
  async click(text: string, where?: string) { (await until(() => find(text, where), 'click ' + text)).click(); await sleep(120) },
  async option(text: string) { (await until(() => [...document.querySelectorAll<HTMLElement>('[role=option], .menu-item, [role=menuitem]')].filter(shown).find((e) => clean(e.textContent).includes(text)), 'option ' + text)).click(); await sleep(150) },
  async fill(label: string, value: string, where?: string) {
    const box = await until(() => field(label, where), 'field ' + label)
    box.closest('details')?.setAttribute('open', '')
    const input = box.querySelector<HTMLInputElement>('input:not([type=checkbox]), textarea, select')
    if (!input) throw new Error('No input in ' + label)
    if (input instanceof HTMLSelectElement) { const option = [...input.options].find((o) => o.textContent?.includes(value)); if (!option) throw new Error('No option ' + value); setValue(input, option.value) }
    else { input.focus(); setValue(input, value); input.dispatchEvent(new Event('blur', { bubbles: true })) }
    await sleep(120)
  },
  async type(css: string, value: string) { const input = await until(() => [...scope().querySelectorAll<HTMLInputElement>(css)].find(shown), css); input.focus(); setValue(input, value); await sleep(150) },
  async pick(target: string | number, value: string) {
    const input = await until(() => typeof target === 'number' ? [...scope().querySelectorAll<HTMLInputElement>('[role=combobox]')].filter(shown).at(target) : field(target)?.querySelector<HTMLInputElement>('[role=combobox]'), 'picker ' + target)
    input.focus(); input.click(); setValue(input, value); await sleep(500)
    await this.option(value); await sleep(350)
  },
  async openDetails(text: string) { const s = await until(() => find(text, undefined, 'summary'), 'details ' + text); (s.parentElement as HTMLDetailsElement).open = true; await sleep(100) },
  async scroll(text: string) { const e = await until(() => find(text, undefined, 'h1, h2, h3, h4, legend, summary, button, label, th, .sheet-head, strong, td, p'), 'scroll ' + text); e.scrollIntoView({ block: 'center' }); await sleep(200) },
  command(name: any) { commands.emit(name) },
  lock() { useSession.getState().lock() },
  session(patch: any) { useSession.setState({ ...useSession.getState(), ...patch }) },
  async text(value: string) { await until(() => clean(scope('page').textContent).includes(value), 'text ' + value) },
  async idle() {
    await sleep(250)
    const end = Date.now() + 9000
    while (Date.now() < end && (queryClient.isFetching() > 0 || document.querySelector('.animate-spin'))) await sleep(100)
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.complete ? null : i.decode().catch(() => null)))
    await sleep(250)
  },
  unmark() { document.getElementById('guide-marks')?.remove() },
  /** Numbered callouts over the named controls; returns the legend actually drawn. */
  mark(items: (string | { t: string; as?: string; in?: string; kind?: string })[]) {
    this.unmark()
    const layer = document.createElement('div'); layer.id = 'guide-marks'; layer.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
    const legend: string[] = [], missing: string[] = []
    for (const raw of items) {
      const item = typeof raw === 'string' ? { t: raw } as any : raw
      const element = item.kind === 'field' ? field(item.t, item.in) : find(item.t, item.in) ?? field(item.t, item.in) ?? find(item.t, item.in, 'h1, h2, h3, h4, legend, th, strong, .sheet-head, .figure-label, td') ?? find(item.t, 'page')
      if (!element || !shown(element)) { missing.push(item.t); continue }
      const r = element.getBoundingClientRect()
      if (r.bottom < 4 || r.top > innerHeight - 4 || r.right < 0 || r.left > innerWidth) { missing.push(item.t + ' (off screen)'); continue }
      legend.push(item.as ?? item.t)
      const box = document.createElement('div')
      box.style.cssText = `position:fixed;left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;border:2.5px solid #e0452f;border-radius:10px;box-shadow:0 0 0 2px rgba(255,255,255,.85)`
      const badge = document.createElement('div'); badge.textContent = String(legend.length)
      badge.style.cssText = `position:fixed;left:${Math.min(innerWidth - 26, r.right - 8)}px;top:${Math.max(2, r.top - 15)}px;width:24px;height:24px;border-radius:50%;background:#e0452f;color:#fff;font:700 13px/24px Cairo,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff`
      layer.append(box, badge)
    }
    document.body.append(layer)
    return { legend, missing }
  },
  rect() { const open = dialogs(); if (!open.length) return null; const r = open[open.length - 1].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } },
}
;(window as any).guide = guide
const style = document.createElement('style'); style.textContent = '[data-sonner-toaster], .setup-banner { display:none !important } * { animation-duration: 0s !important; transition-duration: 0s !important; caret-color: transparent !important }'; document.head.append(style)

function Root() {
  const [ready, setReady] = useState(false)
  ;(window as any).__show = setReady
  return <QueryClientProvider client={queryClient}>
    {view === 'activate' ? <LicenseGate><div /></LicenseGate> : view === 'picker' ? <CompanyPicker /> : view === 'login' ? <Login /> : ready && <Shell />}
    {view === 'gate' && <PrivacyGate />}
    <DialogHost /><PrintPreviewHost /><Toaster />
  </QueryClientProvider>
}
if (view !== 'shell') {
  usePrivacy.setState({ enabled: true, concealed: view === 'gate' } as any)
  useSession.setState({ phase: view === 'login' ? 'login' : view === 'gate' ? 'ready' : 'pick', profile: { id: 'guide', name: company.name, mode: 'local', createdAt: '' } as any, info: { company, version: '1.0.0' } })
  void usePrefs.getState().load()
}
createRoot(document.getElementById('root')!).render(<Root />)
