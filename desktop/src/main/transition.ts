/**
 * Owns which surface is visible (game or ERP) and a monotonically increasing
 * transition revision that invalidates stale completions. This module performs
 * no Electron work itself: it drives injected hooks, so the switching protocol
 * can be unit-tested without a display.
 *
 * Protocol:
 *  - Reveal keeps the game visible and prepares the ERP; the ERP window is only
 *    shown once the renderer acknowledges the current revision (its protected
 *    screen is committed). A hide that arrives first bumps the revision, so the
 *    late acknowledgement is ignored.
 *  - Hide conceals and switches to the game immediately, arming the password
 *    veil so the next authenticated reveal cannot show content without a check.
 */
import type { PrivacyState } from '../shared/types'

export type Mode = 'game' | 'erp'

/**
 * How the game takes over when the ERP is concealed:
 *  - focus: a manual switch; bring the game forward.
 *  - inactive: computer lock/sleep; show the game without stealing focus.
 *  - minimized: the ERP was minimized; keep the app minimized so restoring shows the game.
 */
export type GamePresentation = 'focus' | 'inactive' | 'minimized'

export interface TransitionHooks {
  ensureErpWindow(): void
  /** Make the ERP the only visible surface (hides the game). */
  showErp(): void
  /** Make the game the only visible surface (hides the ERP). */
  showGame(presentation: GamePresentation): void
  sendPrepare(state: PrivacyState): void
  sendHide(revision: number): void
  onModeChange(mode: Mode): void
  /** Preparation did not acknowledge in time; the game stays usable. */
  onRevealTimeout?(): void
}

export class TransitionController {
  private revisionValue = 0
  private veilValue = false
  private modeValue: Mode = 'game'
  private pendingReveal: number | null = null

  constructor(private readonly hooks: TransitionHooks) {}

  get mode(): Mode { return this.modeValue }
  get revision(): number { return this.revisionValue }
  get veil(): boolean { return this.veilValue }
  state(): PrivacyState { return { revision: this.revisionValue, veil: this.veilValue } }

  /** The secret shortcut: reveal the ERP from the game, or hide it back to the game. */
  toggle(): void {
    if (this.modeValue === 'game') this.reveal()
    else this.hide()
  }

  /** Begin revealing the ERP. The game stays visible until {@link ready}. */
  reveal(): void {
    const revision = ++this.revisionValue
    this.pendingReveal = revision
    this.hooks.ensureErpWindow()
    this.hooks.sendPrepare({ revision, veil: this.veilValue })
  }

  /** The renderer reports its protected screen for `revision` is ready to show. */
  ready(revision: number): void {
    if (this.pendingReveal !== revision) return // stale or cancelled by a later hide
    this.pendingReveal = null
    // Mode first, so a window "show" guard can tell this sanctioned reveal from
    // an unsanctioned one (e.g. restoring a stray minimized window).
    const changed = this.modeValue !== 'erp'
    this.modeValue = 'erp'
    this.hooks.showErp()
    if (changed) this.hooks.onModeChange('erp')
  }

  /** Conceal the ERP and return to the game, arming the password veil. */
  hide(presentation: GamePresentation = 'focus'): void {
    const revision = ++this.revisionValue
    this.pendingReveal = null
    this.veilValue = true
    this.hooks.sendHide(revision)
    this.hooks.showGame(presentation)
    if (this.modeValue !== 'game') {
      this.modeValue = 'game'
      this.hooks.onModeChange('game')
    }
  }

  /**
   * The ERP renderer reloaded, crashed, or otherwise lost its protected screen.
   * Return to the game and require a fresh preparation (and password) next time.
   */
  erpLost(): void {
    this.veilValue = true
    this.hide()
  }

  /** The renderer verified the password for `revision`; drop the veil only if still current. */
  markUnlocked(revision: number): void {
    if (revision === this.revisionValue && this.modeValue === 'erp') this.veilValue = false
  }

  /** Called by the owner if a reveal's readiness acknowledgement never arrives. */
  revealTimedOut(revision: number): void {
    if (this.pendingReveal !== revision) return
    this.pendingReveal = null
    this.hooks.onRevealTimeout?.()
  }

  get awaitingReveal(): number | null { return this.pendingReveal }
}
