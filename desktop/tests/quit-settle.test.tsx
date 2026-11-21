import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useWorkspace } from '../src/renderer/src/store/workspace'
import { registerDraft } from '../src/renderer/src/workspace/draftRegistry'

let storage: Map<string, string>
beforeEach(() => {
  storage = new Map()
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) })
  useWorkspace.getState().init('company-q:user-q')
})
const state = () => useWorkspace.getState()
const active = () => state().tabs.find((t) => t.id === state().active)!

/** An unfinished invoice plus a nested supporting form registered on the same tab. */
function unfinishedInvoice(save = vi.fn(async () => undefined), nestedSave = vi.fn(async () => undefined)) {
  state().open('/docs/sales_invoice/new')
  const id = active().id
  const discard = vi.fn(async () => undefined), nestedDiscard = vi.fn(async () => undefined)
  const off = [registerDraft(id, { save, discard }), registerDraft(id, { save: nestedSave, discard: nestedDiscard })]
  state().setDirty(id, true)
  return { id, save, discard, nestedSave, nestedDiscard, cleanup: () => off.forEach((f) => f()) }
}

describe('quit-time settling of unfinished work', () => {
  it('saves every draft, including nested supporting forms, then marks the work saved', async () => {
    const f = unfinishedInvoice()
    expect(await state().settleAll('save')).toBe(true)
    expect(f.save).toHaveBeenCalledOnce()
    expect(f.nestedSave).toHaveBeenCalledOnce()
    expect(state().tabs.find((t) => t.id === f.id)).toMatchObject({ dirty: false, savedDraft: true })
    f.cleanup()
  })

  it('discards every draft and clears the unfinished marker', async () => {
    const f = unfinishedInvoice()
    expect(await state().settleAll('discard')).toBe(true)
    expect(f.discard).toHaveBeenCalledOnce()
    expect(f.nestedDiscard).toHaveBeenCalledOnce()
    expect(state().tabs.find((t) => t.id === f.id)).toMatchObject({ dirty: false, savedDraft: false })
    f.cleanup()
  })

  it('refuses to save — changing nothing — when a dirty form cannot be saved as a draft', async () => {
    state().open('/inventory/products/new')
    const id = active().id
    state().setDirty(id, true) // no draft handler registered
    expect(await state().settleAll('save')).toBe(false)
    expect(state().tabs.find((t) => t.id === id)?.dirty).toBe(true)
  })

  it('keeps the work unfinished when saving fails, so the quit is cancelled', async () => {
    const f = unfinishedInvoice(vi.fn(async () => { throw new Error('disk full') }))
    expect(await state().settleAll('save')).toBe(false)
    expect(state().tabs.find((t) => t.id === f.id)?.dirty).toBe(true)
    f.cleanup()
  })

  it('succeeds with nothing to do when there is no unfinished work', async () => {
    expect(await state().settleAll('save')).toBe(true)
  })
})
