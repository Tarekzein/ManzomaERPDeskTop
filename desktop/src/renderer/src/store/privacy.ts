import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import { isDesktop, platform } from '@/lib/platform'

/**
 * ERP-side privacy state for the desktop game/ERP switch.
 *
 * `concealed` is the master switch: while it is true, an authenticated
 * workspace stays mounted (editors, drafts, transactions untouched) but hidden
 * behind the opaque password gate. Only a password check — or a fresh login —
 * that still belongs to the current transition `revision` clears it.
 *
 * The transitions are pure functions (exported for tests); the store wires them
 * to the main-process bridge. Browsers never enable any of this.
 */
export interface PrivacyModel {
  revision: number
  concealed: boolean
}

/** Preparing a reveal: an authenticated workspace always needs the password first. */
export function prepared(revision: number, authenticated: boolean): PrivacyModel {
  return { revision, concealed: authenticated }
}

/** Hiding conceals immediately. */
export function hidden(revision: number): PrivacyModel {
  return { revision, concealed: true }
}

/**
 * A login finished. A fresh, uninterrupted login satisfies the password; one
 * that started before a later hide must not expose the workspace.
 */
export function afterLogin(model: PrivacyModel, startRevision: number): PrivacyModel {
  return { ...model, concealed: startRevision !== model.revision }
}

/** A remembered session was restored without a password: require one before showing it. */
export function afterRestore(model: PrivacyModel): PrivacyModel {
  return { ...model, concealed: true }
}

/** A password check succeeded. It only unlocks if no hide happened meanwhile. */
export function afterVerify(model: PrivacyModel, revisionAtSubmit: number): PrivacyModel {
  return revisionAtSubmit === model.revision ? { ...model, concealed: false } : model
}

interface PrivacyStore extends PrivacyModel {
  /** True on desktop once wired to the main process. */
  enabled: boolean
  /** Increments on every hide, so password fields and toasts can react. */
  hideCount: number
  init(authenticated: () => boolean): () => void
  returnToGame(): void
  sessionRestored(): void
  loginCompleted(startRevision: number): void
  /** Run a password check; reveal only if it still belongs to the current revision. */
  verify(check: () => Promise<void>): Promise<boolean>
}

/** Let React commit the state just set before acknowledging. (rAF does not run in a hidden window.) */
const committed = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export const usePrivacy = create<PrivacyStore>((set, get) => {
  const reportUnlocked = (revision: number) => {
    if (get().enabled && !get().concealed && get().revision === revision) void platform.privacy.unlocked(revision).catch(() => undefined)
  }
  return {
    revision: 0,
    concealed: false,
    enabled: false,
    hideCount: 0,

    init(authenticated) {
      if (!isDesktop) return () => undefined
      set({ enabled: true })
      const acknowledge = async (revision: number) => {
        await committed()
        if (get().revision !== revision) return // superseded by a newer transition
        await platform.privacy.ready(revision).catch(() => undefined)
        reportUnlocked(revision)
      }
      const offPrepare = platform.privacy.onPrepare(({ revision }) => {
        if (revision < get().revision) return
        set(prepared(revision, authenticated()))
        void acknowledge(revision)
      })
      const offHide = platform.privacy.onHide(({ revision }) => {
        if (revision < get().revision) return
        set({ ...hidden(revision), hideCount: get().hideCount + 1 })
      })
      // A preparation can be sent before these listeners exist (the window was
      // just created): read the current state once so it is never missed.
      void platform.privacy.state().then(({ revision }) => {
        if (revision < get().revision) return
        set(prepared(revision, authenticated()))
        void acknowledge(revision)
      }).catch(() => undefined)
      return () => { offPrepare(); offHide() }
    },

    returnToGame() {
      if (get().enabled) void platform.privacy.returnToGame().catch(() => undefined)
    },

    sessionRestored() {
      if (get().enabled) set(afterRestore(get()))
    },

    loginCompleted(startRevision) {
      if (!get().enabled) return
      set(afterLogin(get(), startRevision))
      reportUnlocked(get().revision)
    },

    async verify(check) {
      const revisionAtSubmit = get().revision
      await check() // throws on a wrong password, an expired session or no connection
      const next = afterVerify(get(), revisionAtSubmit)
      if (next.concealed) return false
      set(next)
      reportUnlocked(revisionAtSubmit)
      return true
    },
  }
})

/** Clear a password (or other secret) field whenever the ERP is hidden. Never persisted. */
export function useClearOnHide(clear: () => void): void {
  const hideCount = usePrivacy((state) => state.hideCount)
  const first = useRef(hideCount)
  const latest = useRef(clear)
  latest.current = clear
  useEffect(() => { if (hideCount !== first.current) latest.current() }, [hideCount])
}

/** Whether the opaque gate is currently covering an authenticated workspace. */
export function useGateActive(authenticated: boolean): boolean {
  const { enabled, concealed } = usePrivacy()
  return enabled && concealed && authenticated
}
