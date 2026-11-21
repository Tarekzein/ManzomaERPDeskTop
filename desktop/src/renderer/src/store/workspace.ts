import { create } from 'zustand'
import { areaForPath, isRecordPath, listForPath, normalizePath, type AreaKey } from '@/workspace/areas'
import { draftActions } from '@/workspace/draftRegistry'

/** Internal screens live inside an area; they are not top-level user tabs. */
export interface Tab {
  id: string
  path: string
  title?: string
  dirty?: boolean
  area?: AreaKey
  parentId?: string
  related?: boolean
  savedDraft?: boolean
  revision?: number
  viewState?: Record<string, unknown>
}
export interface NavigationOptions { newTab?: boolean; title?: string; area?: AreaKey; origin?: 'global'; related?: boolean }
interface NavigationGuard { ids: string[]; proceed: () => void; error?: string; busy?: boolean; reset?: boolean }
interface WorkspaceState {
  key: string | null
  tabs: Tab[]
  active: string | null
  lastActive: Partial<Record<AreaKey, string>>
  pending: NavigationGuard | null
  init(key: string): void
  open(path: string, opts?: NavigationOptions): void
  showArea(area: AreaKey, fallback: string): void
  showView(area: AreaKey, path: string): void
  replace(id: string, path: string): void
  close(id: string): void
  closeOthers(id: string): void
  activate(id: string): void
  setTitle(id: string, title: string): void
  setDirty(id: string, dirty: boolean): void
  setViewState(id: string, values: Record<string, unknown>): void
  requestLeave(proceed: () => void): void
  requestReplace(id: string, proceed: () => void): void
  resolveGuard(choice: 'save' | 'discard' | 'cancel'): Promise<void>
  /**
   * Resolve every unfinished tab at once for an application quit, using the
   * same draft registry as the navigation guard (nested supporting forms
   * included). Returns false — changing nothing — if a dirty form cannot be
   * saved as a draft or saving fails, so the quit is cancelled and work kept.
   */
  settleAll(choice: 'save' | 'discard'): Promise<boolean>
}
const uid = () => Math.random().toString(36).slice(2, 10)
const owner = (tab: Tab): AreaKey => tab.area ?? areaForPath(tab.path)
const relatedResults = new Map<string, (record: any) => void>()

function persist(state: WorkspaceState) {
  if (!state.key) return
  try {
    // Form values are kept by the encrypted draft bridge, never in localStorage.
    localStorage.setItem(`erp.workspaces.v2.${state.key}`, JSON.stringify({ version: 2, tabs: state.tabs.map(({ dirty, ...tab }) => ({ ...tab, savedDraft: tab.savedDraft || dirty || undefined })), active: state.active, lastActive: state.lastActive }))
  } catch { /* Private browsing or unavailable storage. */ }
}

export const useWorkspace = create<WorkspaceState>((set, get) => {
  const commit = (patch: Partial<WorkspaceState>) => { set(patch); persist(get()) }
  const activate = (id: string) => {
    const tab = get().tabs.find(t => t.id === id)
    if (tab) commit({ active: id, lastActive: { ...get().lastActive, [owner(tab)]: id } })
  }
  const guard = (ids: string[], proceed: () => void, reset = true) => {
    const dirty = ids.filter(id => get().tabs.some(t => t.id === id && t.dirty))
    if (!dirty.length) proceed()
    else if (!get().pending) set({ pending: { ids: dirty, proceed, reset } })
  }
  const remove = (id: string) => {
    const tab = get().tabs.find(t => t.id === id)
    if (!tab) return
    if (!tab.savedDraft) relatedResults.delete(id)
    let tabs = tab.savedDraft ? get().tabs : get().tabs.filter(t => t.id !== id)
    let parent = tabs.find(t => t.id === tab.parentId) ?? tabs.find(t => owner(t) === owner(tab) && !t.parentId)
    if (!parent) { parent = { id: uid(), path: listForPath(tab.path), area: owner(tab) }; tabs = [...tabs, parent] }
    commit({ tabs, active: parent.id, lastActive: { ...get().lastActive, [owner(parent)]: parent.id } })
  }
  return {
    key: null, tabs: [], active: null, lastActive: {}, pending: null,
    init(key) {
      relatedResults.clear()
      let tabs: Tab[] = [{ id: uid(), path: '/dashboard', area: 'today' }]
      let active = tabs[0].id
      let lastActive: Partial<Record<AreaKey, string>> = {}
      try {
        const saved = JSON.parse(localStorage.getItem(`erp.workspaces.v2.${key}`) || 'null')
        const old = saved ?? JSON.parse(localStorage.getItem(`erp.tabs.${key}`) || 'null')
        if (old?.tabs?.length) {
          const seen = new Set<string>()
          tabs = old.tabs.map((t: Tab) => ({ ...t, path: normalizePath(t.path ?? '') })).filter((t: Tab) => typeof t.path === 'string' && t.path.startsWith('/') && !seen.has(t.path) && seen.add(t.path)).map((t: Tab) => ({ ...t, path: normalizePath(t.path), area: t.area ?? areaForPath(t.path), dirty: false, related: false }))
          if (!tabs.length) tabs = [{ id: uid(), path: '/dashboard', area: 'today' }]
          for (const tab of tabs) lastActive[owner(tab)] = tab.id
          if (saved?.lastActive) lastActive = { ...lastActive, ...saved.lastActive }
          active = tabs.some(t => t.id === old.active) ? old.active : tabs[0].id
        }
      } catch { /* Start at Today when stored navigation is invalid. */ }
      commit({ key, tabs, active, lastActive, pending: null })
    },
    open(raw, opts = {}) {
      const path = normalizePath(raw)
      const current = get().tabs.find(t => t.id === get().active)
      const contextual = isRecordPath(path) || (new URLSearchParams(path.split('?')[1]).has('party') && current && isRecordPath(current.path))
      const area = opts.area ?? (contextual && current && owner(current) !== 'today' && opts.origin !== 'global' ? owner(current) : areaForPath(path))
      const execute = () => {
        const existing = !opts.related && get().tabs.find(t => t.path === path && owner(t) === area)
        if (existing) {
          const query = new URLSearchParams(path.split('?')[1])
          // Reopen a dismissed query-driven supporting form without losing a draft.
          if (!existing.dirty && !existing.savedDraft && ['new', 'open', 'visit'].some(key => query.has(key))) commit({ tabs: get().tabs.map(frame => frame.id === existing.id ? { ...frame, revision: (frame.revision ?? 0) + 1 } : frame) })
          activate(existing.id); return
        }
        let parent = contextual && current && owner(current) === area ? current : undefined
        let tabs = get().tabs
        if (contextual && !parent) {
          const list = listForPath(path)
          parent = tabs.find(t => t.path === list && owner(t) === area)
          if (!parent && list !== path) { parent = { id: uid(), path: list, area }; tabs = [...tabs, parent] }
        }
        const tab: Tab = { id: uid(), path, area, parentId: parent?.id, related: opts.related, title: opts.title }
        commit({ tabs: [...tabs, tab], active: tab.id, lastActive: { ...get().lastActive, [area]: tab.id } })
      }
      const previous = get().tabs.find(t => t.id === get().lastActive[area])
      const replacing = previous && previous.path !== path && (opts.origin === 'global' || !contextual || (!opts.related && previous.path.split('?')[0].endsWith('/new') && path.split('?')[0].endsWith('/new')))
      guard(replacing ? [previous.id] : [], execute)
    },
    showArea(area, fallback) {
      const existing = get().tabs.find(t => t.id === get().lastActive[area]) ?? get().tabs.find(t => owner(t) === area)
      if (existing) activate(existing.id)
      else get().open(fallback, { area })
    },
    showView(area, path) { get().open(path, { area, origin: 'global' }) },
    replace(id, path) {
      commit({ tabs: get().tabs.map(t => t.id === id ? { ...t, path: normalizePath(path), dirty: false, savedDraft: false, title: undefined } : t) })
    },
    close(id) { guard([id], () => remove(id)) },
    closeOthers(id) { activate(id) },
    activate,
    setTitle(id, title) {
      if (get().tabs.some(t => t.id === id && t.title !== title)) commit({ tabs: get().tabs.map(t => t.id === id ? { ...t, title } : t) })
    },
    setDirty(id, dirty) {
      if (get().tabs.some(t => t.id === id && Boolean(t.dirty) !== dirty)) commit({ tabs: get().tabs.map(t => t.id === id ? { ...t, dirty, savedDraft: false } : t) })
    },
    setViewState(id, values) { commit({ tabs: get().tabs.map(t => t.id === id ? { ...t, viewState: { ...t.viewState, ...values } } : t) }) },
    requestLeave(proceed) { guard(get().tabs.map(t => t.id), proceed) },
    requestReplace(id, proceed) { guard([id], proceed, false) },
    async resolveGuard(choice) {
      const pending = get().pending
      if (!pending || pending.busy) return
      if (choice === 'cancel') { set({ pending: null }); return }
      set({ pending: { ...pending, busy: true, error: undefined } })
      try {
        for (const id of pending.ids) {
          const handler = draftActions(id)
          if (choice === 'save') {
            if (!handler) throw new Error('This form cannot be saved as a local draft. Choose Keep editing and save it first.')
            await handler.save()
          } else await handler?.discard()
        }
        const ids = new Set(pending.ids)
        commit({ tabs: get().tabs.map(t => ids.has(t.id) ? { ...t, dirty: false, savedDraft: choice === 'save' } : t), pending: null })
        if (choice === 'discard' && pending.reset !== false) commit({ tabs: get().tabs.map(t => ids.has(t.id) ? { ...t, revision: (t.revision ?? 0) + 1 } : t) })
        pending.proceed()
      } catch (error) { set({ pending: { ...pending, busy: false, error: error instanceof Error ? error.message : String(error) } }) }
    },
    async settleAll(choice) {
      const ids = get().tabs.filter(t => t.dirty).map(t => t.id)
      if (choice === 'save' && ids.some(id => !draftActions(id))) return false
      try {
        for (const id of ids) {
          const handler = draftActions(id)
          if (choice === 'save') await handler!.save()
          else await handler?.discard()
        }
      } catch { return false }
      const settled = new Set(ids)
      commit({ tabs: get().tabs.map(t => settled.has(t.id) ? { ...t, dirty: false, savedDraft: choice === 'save' } : t) })
      return true
    },
  }
})

export function navigate(path: string, opts?: NavigationOptions) { useWorkspace.getState().open(path, opts) }
export function openRelated(path: string, onSaved: (record: any) => void) {
  const state = useWorkspace.getState()
  state.open(path, { related: true })
  const id = useWorkspace.getState().active
  if (id && id !== state.active) relatedResults.set(id, onSaved)
}
export function completeRelated(id: string, record: any): boolean {
  const callback = relatedResults.get(id)
  if (!callback) return false
  relatedResults.delete(id)
  callback(record)
  useWorkspace.getState().setDirty(id, false)
  useWorkspace.getState().close(id)
  return true
}
