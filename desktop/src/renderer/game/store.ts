import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { ArcadeBridge } from '@shared/types'

declare global {
  interface Window {
    arcade?: ArcadeBridge
  }
}
import { type Board, computerMove, evaluate, other } from './engine'
import {
  type GameState, type Locale, type Settings, applyMove, applySettings, computerToMove, deserialize, newRound, resetScores, serialize,
} from './state'
import { playEffect } from './sound'

/** Game-only storage key, kept in the game window's own isolated session partition. */
export const STORAGE_KEY = 'xo-arcade.game'
export const COMPUTER_DELAY_MS = 450

export interface GameStore {
  game: GameState
  /** The computer has a move scheduled. Human input is disabled meanwhile. */
  thinking: boolean
  /** The game window is visible; computer turns only run while it is. */
  visible: boolean
  /** A generic, content-free notice to show (e.g. please try again). */
  notice: 'retry' | null
  play(index: number): void
  startNewRound(): void
  updateSettings(patch: Partial<Settings>): void
  clearScores(): void
  setVisible(visible: boolean): void
  setNotice(notice: 'retry' | null): void
  /** Start the computer's turn if one is due (e.g. after restoring a saved match). */
  resume(): void
}

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export interface GameStoreOptions {
  storage?: StorageLike | null
  locale?: Locale
  random?: () => number
  delay?: number
  sound?: (effect: Parameters<typeof playEffect>[0], enabled: boolean) => void
}

const boardKey = (board: Board) => board.map((c) => c ?? '.').join('')

export function createGameStore(options: GameStoreOptions = {}): StoreApi<GameStore> {
  const storage = options.storage ?? null
  const random = options.random ?? Math.random
  const delay = options.delay ?? COMPUTER_DELAY_MS
  const sound = options.sound ?? playEffect

  let raw: string | null = null
  try { raw = storage?.getItem(STORAGE_KEY) ?? null } catch { raw = null }
  const initial = deserialize(raw, options.locale ?? 'ar')

  // Each schedule or cancel takes a new token; a timer only acts if its token
  // is still current AND the board is unchanged since it was scheduled.
  let token = 0
  let timer: ReturnType<typeof setTimeout> | null = null

  const store = createStore<GameStore>((set, get) => {
    const cancel = () => {
      token++
      if (timer) { clearTimeout(timer); timer = null }
      if (get().thinking) set({ thinking: false })
    }

    /** Sound feedback for a state transition caused by one move. */
    const effects = (before: GameState, after: GameState) => {
      if (before === after) return
      const enabled = after.settings.sound
      const placed = after.board.findIndex((c, i) => c !== before.board[i])
      if (placed >= 0) sound(after.board[placed] === 'X' ? 'x' : 'o', enabled)
      const outcome = evaluate(after.board)
      if (!outcome.over) return
      if (outcome.draw) sound('draw', enabled)
      else if (after.settings.mode === 'two-player' || outcome.winner === after.settings.humanSymbol) sound('win', enabled)
      else sound('lose', enabled)
    }

    const schedule = () => {
      cancel()
      const { game, visible } = get()
      if (!visible || !computerToMove(game)) return
      const mine = ++token
      const snapshot = boardKey(game.board)
      set({ thinking: true })
      timer = setTimeout(() => {
        timer = null
        if (mine !== token) return
        const current = get().game
        if (boardKey(current.board) !== snapshot || !computerToMove(current) || !get().visible) { set({ thinking: false }); return }
        const move = computerMove(current.board, other(current.settings.humanSymbol), current.settings.difficulty, random)
        const next = move === null ? current : applyMove(current, move)
        set({ game: next, thinking: false })
        effects(current, next)
      }, delay)
    }

    return {
      game: initial,
      thinking: false,
      visible: true,
      notice: null,

      play(index) {
        const { game, thinking } = get()
        // The human cannot play for the computer, while it thinks, or after the round ends.
        if (thinking || computerToMove(game)) return
        const next = applyMove(game, index)
        if (next === game) return
        set({ game: next })
        effects(game, next)
        schedule()
      },

      startNewRound() {
        cancel()
        set({ game: newRound(get().game) })
        schedule()
      },

      updateSettings(patch) {
        const before = get().game
        const next = applySettings(before, patch)
        const restarted = next.board !== before.board && next.board.every((c) => c === null)
        if (restarted) cancel()
        set({ game: next })
        if (restarted) schedule()
      },

      clearScores() {
        set({ game: resetScores(get().game) })
      },

      setVisible(visible) {
        if (visible === get().visible) return
        set({ visible })
        // Hidden: drop any pending computer move. Visible again: resume it once.
        if (visible) schedule()
        else cancel()
      },

      setNotice(notice) { set({ notice }) },

      resume() {
        if (!get().thinking) schedule()
      },
    }
  })

  // Persist settings, the current match and scores whenever they change.
  let last = store.getState().game
  store.subscribe((state) => {
    if (state.game === last) return
    last = state.game
    try { storage?.setItem(STORAGE_KEY, serialize(state.game)) } catch { /* storage unavailable: keep playing */ }
  })

  // A restored match may be waiting on the computer (e.g. the human plays O).
  queueMicrotask(() => store.getState().resume())

  return store
}

let instance: StoreApi<GameStore> | null = null

export function gameStore(): StoreApi<GameStore> {
  if (!instance) {
    let storage: StorageLike | null = null
    try { storage = window.localStorage } catch { storage = null }
    instance = createGameStore({ storage, locale: window.arcade?.locale ?? 'ar' })
  }
  return instance
}

export function useGame<T>(selector: (state: GameStore) => T): T {
  return useStore(gameStore(), selector)
}
