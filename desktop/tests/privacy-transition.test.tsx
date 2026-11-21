import { describe, expect, it, vi } from 'vitest'
import { TransitionController, type TransitionHooks } from '../src/main/transition'

function setup() {
  const visible = { game: true, erp: false }
  const prepares: { revision: number; veil: boolean }[] = []
  const hides: number[] = []
  const modes: string[] = []
  let erpCreated = 0
  const hooks: TransitionHooks = {
    ensureErpWindow: () => { erpCreated++ },
    showErp: () => { visible.erp = true; visible.game = false },
    showGame: () => { visible.game = true; visible.erp = false },
    sendPrepare: (state) => prepares.push(state),
    sendHide: (revision) => hides.push(revision),
    onModeChange: (mode) => modes.push(mode),
    onRevealTimeout: vi.fn(),
  }
  const t = new TransitionController(hooks)
  return { t, hooks, visible, prepares, hides, modes, erpCreated: () => erpCreated }
}

describe('privacy transition controller', () => {
  it('starts in game mode with nothing concealed', () => {
    const { t, visible } = setup()
    expect(t.mode).toBe('game')
    expect(visible).toEqual({ game: true, erp: false })
    expect(t.state()).toEqual({ revision: 0, veil: false })
  })

  it('keeps the game visible until the ERP acknowledges the current revision', () => {
    const { t, visible, prepares } = setup()
    t.reveal()
    expect(prepares).toEqual([{ revision: 1, veil: false }])
    expect(visible).toEqual({ game: true, erp: false })
    t.ready(1)
    expect(visible).toEqual({ game: false, erp: true })
    expect(t.mode).toBe('erp')
  })

  it('creates the ERP window only when revealing', () => {
    const s = setup()
    expect(s.erpCreated()).toBe(0)
    s.t.reveal()
    expect(s.erpCreated()).toBe(1)
  })

  it('hides immediately and arms the veil for the next reveal', () => {
    const { t, visible, prepares, hides } = setup()
    t.reveal(); t.ready(1)
    t.hide()
    expect(visible).toEqual({ game: true, erp: false })
    expect(hides).toEqual([2])
    expect(t.veil).toBe(true)
    t.reveal()
    expect(prepares.at(-1)).toEqual({ revision: 3, veil: true })
  })

  it('ignores a stale readiness acknowledgement after a hide', () => {
    const { t, visible } = setup()
    t.reveal() // revision 1, pending
    t.hide() // revision 2 cancels the reveal
    t.ready(1) // late ack for the cancelled reveal
    expect(visible).toEqual({ game: true, erp: false })
    expect(t.mode).toBe('game')
  })

  it('ignores an acknowledgement for a revision it never requested', () => {
    const { t, visible } = setup()
    t.reveal()
    t.ready(99)
    expect(visible.erp).toBe(false)
  })

  it('handles rapid repeated switching with exactly one surface visible', () => {
    const { t, visible } = setup()
    for (let i = 0; i < 20; i++) {
      t.toggle()
      if (t.awaitingReveal !== null) t.ready(t.awaitingReveal)
      expect(Number(visible.game) + Number(visible.erp)).toBe(1)
    }
  })

  it('drops the veil only for an unlock that matches the current revision', () => {
    const { t } = setup()
    t.reveal(); t.ready(1); t.hide() // veil armed, revision 2
    t.reveal() // revision 3
    t.ready(3)
    t.markUnlocked(2) // stale unlock from before the reveal
    expect(t.veil).toBe(true)
    t.markUnlocked(3)
    expect(t.veil).toBe(false)
  })

  it('ignores an unlock completed after a later hide', () => {
    const { t } = setup()
    t.reveal(); t.ready(1); t.hide(); t.reveal(); t.ready(3)
    t.hide() // revision 4: the user switched away while verifying
    t.markUnlocked(3)
    expect(t.veil).toBe(true)
  })

  it('returns to the game and re-arms when the ERP renderer is lost', () => {
    const { t, visible } = setup()
    t.reveal(); t.ready(1); t.markUnlocked(1)
    expect(t.veil).toBe(false)
    t.erpLost()
    expect(visible).toEqual({ game: true, erp: false })
    expect(t.veil).toBe(true)
    expect(t.mode).toBe('game')
  })

  it('reports a timed-out preparation and leaves the game visible', () => {
    const { t, hooks, visible } = setup()
    t.reveal()
    t.revealTimedOut(1)
    expect(hooks.onRevealTimeout).toHaveBeenCalledOnce()
    expect(visible.game).toBe(true)
    t.ready(1) // a very late ack after the timeout must not reveal
    expect(visible.erp).toBe(false)
  })

  it('notifies mode changes once per actual change', () => {
    const { t, modes } = setup()
    t.hide() // already in game: bumps the revision but is not a mode change
    t.reveal()
    const revision = t.awaitingReveal!
    t.ready(revision); t.ready(revision)
    t.hide()
    expect(modes).toEqual(['erp', 'game'])
  })
})
