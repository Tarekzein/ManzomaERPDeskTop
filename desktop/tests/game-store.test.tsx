import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY, createGameStore } from '../src/renderer/game/store'
import { applySettings, initialState, serialize } from '../src/renderer/game/state'

const DELAY = 450
let storage: Map<string, string>
const fakeStorage = () => ({ getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => { storage.set(k, v) } })
const marks = (board: (string | null)[]) => board.filter(Boolean).length

beforeEach(() => { vi.useFakeTimers(); storage = new Map() })
afterEach(() => { vi.useRealTimers() })

async function flush() { await Promise.resolve(); await Promise.resolve() }

describe('game store: computer turns', () => {
  it('lets the computer reply once after a human move', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    expect(store.getState().thinking).toBe(true)
    vi.advanceTimersByTime(DELAY)
    expect(store.getState().thinking).toBe(false)
    expect(marks(store.getState().game.board)).toBe(2)
    vi.advanceTimersByTime(DELAY * 5)
    expect(marks(store.getState().game.board)).toBe(2) // no second computer move
  })

  it('ignores human input while the computer is thinking', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    store.getState().play(0) // computer's turn: rejected
    expect(store.getState().game.board[0]).toBeNull()
    expect(marks(store.getState().game.board)).toBe(1)
  })

  it('drops a pending computer move when a new round starts', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    store.getState().startNewRound()
    vi.advanceTimersByTime(DELAY * 3)
    expect(marks(store.getState().game.board)).toBe(0) // human X to move on a fresh board
    expect(store.getState().thinking).toBe(false)
  })

  it('drops a pending move on a play-affecting settings change, then the computer opens once as X', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    store.getState().updateSettings({ humanSymbol: 'O' }) // restart: computer (X) opens
    vi.advanceTimersByTime(DELAY)
    const board = store.getState().game.board
    expect(marks(board)).toBe(1)
    expect(board.filter((c) => c === 'X')).toHaveLength(1)
    vi.advanceTimersByTime(DELAY * 3)
    expect(marks(store.getState().game.board)).toBe(1)
  })

  it('does not restart or cancel for sound or locale changes', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    store.getState().updateSettings({ sound: true, locale: 'en' })
    vi.advanceTimersByTime(DELAY)
    expect(marks(store.getState().game.board)).toBe(2)
  })

  it('pauses while hidden and resumes exactly one computer move when shown', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    store.getState().setVisible(false)
    vi.advanceTimersByTime(DELAY * 3)
    expect(marks(store.getState().game.board)).toBe(1) // nothing happened while hidden
    store.getState().setVisible(true)
    store.getState().setVisible(true) // repeated visibility events must not double-schedule
    vi.advanceTimersByTime(DELAY * 3)
    expect(marks(store.getState().game.board)).toBe(2)
  })

  it('resumes a restored match that is waiting on the computer, once', async () => {
    storage.set(STORAGE_KEY, serialize(applySettings(initialState(), { humanSymbol: 'O' })))
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    expect(store.getState().thinking).toBe(true)
    vi.advanceTimersByTime(DELAY * 4)
    expect(marks(store.getState().game.board)).toBe(1)
  })
})

describe('game store: persistence', () => {
  it('saves settings, the current match and scores to game-only storage', async () => {
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().updateSettings({ mode: 'two-player', sound: true })
    store.getState().play(0)
    const saved = JSON.parse(storage.get(STORAGE_KEY)!)
    expect(saved.settings).toMatchObject({ mode: 'two-player', sound: true })
    expect(saved.board[0]).toBe('X')
    expect([...storage.keys()]).toEqual([STORAGE_KEY])
  })

  it('restores a two-player match and continues from it', async () => {
    const first = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined })
    await flush()
    first.getState().updateSettings({ mode: 'two-player' })
    first.getState().play(0)
    const second = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined })
    await flush()
    expect(second.getState().game.board[0]).toBe('X')
    second.getState().play(1)
    expect(second.getState().game.board[1]).toBe('O')
  })

  it('keeps playing when storage throws', async () => {
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    const store = createGameStore({ storage: broken, delay: DELAY, sound: () => undefined, random: () => 0 })
    await flush()
    store.getState().play(4)
    expect(store.getState().game.board[4]).toBe('X')
  })

  it('counts a finished round once across a reload', async () => {
    const first = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined })
    await flush()
    first.getState().updateSettings({ mode: 'two-player' })
    for (const cell of [0, 3, 1, 4, 2]) first.getState().play(cell)
    expect(first.getState().game.scores.twoPlayer.xWins).toBe(1)
    const second = createGameStore({ storage: fakeStorage(), delay: DELAY, sound: () => undefined })
    await flush()
    second.getState().play(8) // after completion: rejected
    expect(second.getState().game.scores.twoPlayer.xWins).toBe(1)
  })
})

describe('game store: sound', () => {
  it('stays silent by default and plays effects once enabled', async () => {
    const sound = vi.fn()
    const store = createGameStore({ storage: fakeStorage(), delay: DELAY, sound, random: () => 0 })
    await flush()
    store.getState().play(4)
    expect(sound).toHaveBeenCalledWith('x', false) // effects are always requested but disabled
    store.getState().updateSettings({ sound: true })
    vi.advanceTimersByTime(DELAY)
    expect(sound).toHaveBeenLastCalledWith('o', true)
  })
})
