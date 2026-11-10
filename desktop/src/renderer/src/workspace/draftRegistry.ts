export interface DraftActions { save(): Promise<void>; discard(): Promise<void> }
const actions = new Map<string, Set<DraftActions>>()
/** Supporting forms share the parent screen; save every active draft, not just the last one. */
export function registerDraft(id: string, handler: DraftActions): () => void {
  const entries = actions.get(id) ?? new Set<DraftActions>()
  entries.add(handler); actions.set(id, entries)
  return () => { entries.delete(handler); if (!entries.size) actions.delete(id) }
}
export function draftActions(id: string): DraftActions | undefined {
  const entries = actions.get(id)
  if (!entries?.size) return undefined
  return {
    save: async () => { for (const entry of entries) await entry.save() },
    discard: async () => { for (const entry of entries) await entry.discard() },
  }
}
