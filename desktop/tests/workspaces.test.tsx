import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AREAS, allowedView, areaForPath, listForPath, normalizePath, visibleViews } from '../src/renderer/src/workspace/areas'
import { ROUTES, matchRoute } from '../src/renderer/src/workspace/routes'
import { completeRelated, openRelated, useWorkspace } from '../src/renderer/src/store/workspace'
import { paymentMethods } from '../src/renderer/src/lib/docTypes'
import { registerDraft } from '../src/renderer/src/workspace/draftRegistry'

let storage: Map<string, string>
beforeEach(() => {
  storage = new Map()
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) })
  useWorkspace.getState().init('company-a:user-a')
})
const state = () => useWorkspace.getState()
const active = () => state().tabs.find(frame => frame.id === state().active)!

describe('Connected workspace navigation', () => {
  it('preserves an unfinished sale when visiting inventory and returns to the same editor', () => {
    state().showArea('sales', '/docs/sales_invoice')
    state().open('/docs/sales_invoice/new')
    const id = active().id
    state().setDirty(id, true)
    state().showArea('inventory', '/inventory/products')
    expect(active().area).toBe('inventory')
    expect(state().pending).toBeNull()
    state().showArea('sales', '/docs/sales_invoice')
    expect(active()).toMatchObject({ id, dirty: true })
    expect(state().tabs.filter(frame => frame.path === '/docs/sales_invoice/new')).toHaveLength(1)
  })
  it('offers keep editing, save draft and discard before replacing an unfinished editor', async () => {
    state().showArea('sales', '/docs/sales_invoice')
    state().open('/docs/sales_invoice/new')
    const id = active().id
    const save = vi.fn(async () => undefined), discard = vi.fn(async () => undefined)
    const unregister = registerDraft(id, { save, discard })
    state().setDirty(id, true)
    state().showView('sales', '/docs/sales_order')
    expect(state().pending?.ids).toEqual([id])
    await state().resolveGuard('cancel')
    expect(active().id).toBe(id)
    state().showView('sales', '/docs/sales_order')
    await state().resolveGuard('save')
    expect(save).toHaveBeenCalledOnce()
    expect(active().path).toBe('/docs/sales_order')
    expect(state().tabs.find(frame => frame.id === id)?.savedDraft).toBe(true)
    state().activate(id)
    state().setDirty(id, true)
    state().showView('sales', '/docs/sales_return')
    await state().resolveGuard('discard')
    expect(discard).toHaveBeenCalledOnce()
    expect(state().tabs.find(frame => frame.id === id)).toMatchObject({ dirty: false, savedDraft: false, revision: 1 })
    unregister()
  })
  it('does not leave a form when saving its draft fails', async () => {
    state().open('/inventory/products/new')
    const id = active().id
    const unregister = registerDraft(id, { save: async () => { throw new Error('Storage failed') }, discard: async () => undefined })
    state().setDirty(id, true)
    state().showView('inventory', '/inventory/stock')
    await state().resolveGuard('save')
    expect(active().id).toBe(id)
    expect(state().pending?.error).toBe('Storage failed')
    expect(active().dirty).toBe(true)
    unregister()
  })
  it('returns from a related item form and passes the actual saved record to its parent', () => {
    state().open('/inventory/products/new')
    const parentId = active().id
    state().setDirty(parentId, true)
    const picked = vi.fn()
    openRelated('/inventory/products/new', picked)
    expect(active()).toMatchObject({ related: true, parentId })
    const childId = active().id
    const product = { id: 17, name: 'Screws' }
    expect(completeRelated(childId, product)).toBe(true)
    expect(picked).toHaveBeenCalledWith(product)
    expect(active()).toMatchObject({ id: parentId, dirty: true })
    expect(state().tabs.some(frame => frame.id === childId)).toBe(false)
  })
  it('keeps saved drafts accessible after Back, restores stable ids and isolates users', async () => {
    state().showArea('sales', '/docs/sales_invoice')
    state().open('/docs/sales_invoice/new')
    const id = active().id
    const unregister = registerDraft(id, { save: async () => undefined, discard: async () => undefined })
    state().setDirty(id, true)
    state().close(id)
    await state().resolveGuard('save')
    expect(active().path).toBe('/docs/sales_invoice')
    expect(state().tabs.some(frame => frame.id === id && frame.savedDraft)).toBe(true)
    state().init('company-a:user-a')
    expect(state().tabs.some(frame => frame.id === id && frame.savedDraft)).toBe(true)
    state().init('company-a:user-b')
    expect(state().tabs).toHaveLength(1)
    expect(active().path).toBe('/dashboard')
    unregister()
  })
  it('migrates legacy tabs and keeps the record, filters and source parameters', () => {
    storage.set('erp.tabs.legacy', JSON.stringify({ tabs: [{ id: 'home', path: '/advanced' }, { id: 'report', path: '/advanced/overview' }, { id: 'sale', path: '/docs/sales_invoice/42?party=7' }], active: 'sale' }))
    state().init('legacy')
    expect(active()).toMatchObject({ id: 'sale', path: '/docs/sales_invoice/42?party=7', area: 'sales' })
    expect(state().tabs.map(frame => frame.path)).toContain('/reports/overview')
    state().setViewState('sale', { search: 'customer', page: 4 })
    state().init('legacy')
    expect(active().viewState).toEqual({ search: 'customer', page: 4 })
  })
  it('protects unfinished work in every area before leaving a company', async () => {
    state().open('/inventory/products/new'); state().setDirty(active().id, true)
    state().showArea('sales', '/docs/sales_invoice'); state().open('/docs/sales_invoice/new'); state().setDirty(active().id, true)
    const leave = vi.fn()
    state().requestLeave(leave)
    expect(state().pending?.ids).toHaveLength(2)
    await state().resolveGuard('cancel')
    expect(leave).not.toHaveBeenCalled()
  })
  it('recovers safely when saved navigation contains no valid paths', () => {
    storage.set('erp.tabs.invalid', JSON.stringify({ tabs: [{ id: 'broken', path: 'old-invalid-path' }], active: 'broken' }))
    state().init('invalid')
    expect(active().path).toBe('/dashboard')
  })
  it('returns a direct supplier deep link to its supplier directory', () => {
    state().open('/parties/view/7?role=supplier', { origin: 'global' })
    expect(active().area).toBe('purchasing')
    expect(listForPath(active().path)).toBe('/parties/suppliers')
    state().close(active().id)
    expect(active().path).toBe('/parties/suppliers')
  })
  it('reopens a dismissed query-driven form and preserves an unfinished one', () => {
    state().open('/parties/customers?new=1', { origin: 'global' })
    const id = active().id
    expect(state().tabs.find(frame => frame.id === active().parentId)?.path).toBe('/parties/customers')
    state().showArea('sales', '/docs/sales_invoice')
    state().open('/parties/customers?new=1', { origin: 'global' })
    expect(active()).toMatchObject({ id, revision: 1 })
    state().setDirty(id, true)
    state().open('/parties/customers?new=1', { origin: 'global' })
    expect(active()).toMatchObject({ id, revision: 1, dirty: true })
  })
  it('guards a nested editor replacement without resetting the workspace or unrelated work', async () => {
    state().open('/docs/sales_invoice/new'); const sale = active().id; state().setDirty(sale, true)
    state().open('/settings/roles', { origin: 'global' }); const id = active().id; state().setDirty(id, true)
    const replace = vi.fn()
    state().requestReplace(id, replace)
    expect(state().pending?.ids).toEqual([id])
    await state().resolveGuard('discard')
    expect(replace).toHaveBeenCalledOnce()
    expect(active().revision).toBeUndefined()
    expect(state().tabs.find(frame => frame.id === sale)?.dirty).toBe(true)
  })
})

describe('Route and permission coverage', () => {
  it('maps every existing route to a business workspace without deleting deep links', () => {
    for (const route of ROUTES) {
      const path = route.pattern.replace(':type', route.pattern.startsWith('/inventory') ? 'transfer' : 'sales_invoice').replace(':section', route.pattern.startsWith('/settings') ? 'company' : 'visits').replace(':report', route.pattern.startsWith('/finance') ? 'trial-balance' : 'reorder').replace(':kind', 'receipt').replace(':side', 'sales').replace(':id', '7')
      expect(matchRoute(path), path).not.toBeNull()
      expect(AREAS.some(area => area.key === areaForPath(path)), path).toBe(true)
    }
    expect(normalizePath('/advanced')).toBe('/dashboard')
    expect(areaForPath('/service/profiles')).toBe('settings')
    expect(areaForPath('/service/reports')).toBe('reports')
    expect(areaForPath('/crm/leads/4')).toBe('customers')
    expect(areaForPath('/finance/journals/7')).toBe('money')
  })
  it('keeps finance tools and service configuration filtered by actual permissions', () => {
    const permissions = new Set(['service.view', 'products.view'])
    const allowed = (permission: string | string[]) => (Array.isArray(permission) ? permission : [permission]).some(value => permissions.has(value))
    const visible = AREAS.filter(area => area.views.some(view => allowedView(view, allowed))).map(area => area.key)
    expect(visible).toEqual(['today', 'inventory', 'service', 'settings'])
    const service = AREAS.find(area => area.key === 'service')!
    expect(service.views.some(view => view.path === '/service/profiles')).toBe(false)
    expect(AREAS.find(area => area.key === 'money')!.views.filter(view => allowedView(view, allowed))).toEqual([])
  })
})

describe('Simple navigation', () => {
  const all = () => true
  const paths = (key: string, advanced = false, allowed: (p: string | string[]) => boolean = all, current = '') => visibleViews(AREAS.find(area => area.key === key)!, allowed, advanced, current).map(view => view.path)
  it('offers only daily pages by default and every page with advanced tools on', () => {
    expect(paths('customers')).toEqual(['/parties/customers'])
    expect(paths('sales')).toEqual(['/docs/sales_invoice', '/docs/sales_return'])
    expect(paths('service')).toEqual(['/service/due', '/service/requests', '/service/visits', '/service/units'])
    expect(paths('money')).toEqual(['/finance/treasury', '/finance/vouchers/receipt', '/finance/vouchers/payment', '/finance/vouchers/expense'])
    expect(AREAS.flatMap(area => paths(area.key)).length).toBeLessThan(AREAS.flatMap(area => area.views).length * 0.6)
    for (const area of AREAS) expect(paths(area.key, true)).toEqual(area.views.map(view => view.path))
  })
  it('keeps the open advanced page listed and never leaves a role without pages', () => {
    expect(paths('money', false, all, '/finance/cheques/7')).toContain('/finance/cheques')
    expect(paths('money')).not.toContain('/finance/cheques')
    const accountant = (p: string | string[]) => (Array.isArray(p) ? p : [p]).includes('journals.manage')
    expect(paths('money', false, accountant)).toEqual(['/finance/journals'])
  })
  it('offers supplier payments only to people who can see suppliers, without blocking the page itself', () => {
    const cashier = (p: string | string[]) => (Array.isArray(p) ? p : [p]).some(value => ['vouchers.manage', 'treasury.view', 'customers.view'].includes(value))
    expect(paths('money', false, cashier)).not.toContain('/finance/vouchers/payment')
    expect(paths('money', false, cashier, '/finance/vouchers/payment/new')).not.toContain('/finance/vouchers/payment')
    expect(allowedView(AREAS.find(area => area.key === 'money')!.views.find(view => view.path === '/finance/vouchers/payment')!, cashier)).toBe(true)
    expect(paths('money')).toContain('/finance/vouchers/payment')
  })
  it('never offers a page the role may not open', () => {
    expect(paths('money', true, () => false)).toEqual([])
  })
  it('offers cheques as a payment method only with advanced tools or when already chosen', () => {
    const methods = (advanced: boolean, current?: string) => paymentMethods(advanced, current).map(([key]) => key)
    expect(methods(false)).not.toContain('cheque')
    expect(methods(true)).toContain('cheque')
    expect(methods(false, 'cheque')).toContain('cheque')
  })
})
