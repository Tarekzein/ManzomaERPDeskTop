/**
 * Pure game state: settings, the current match, and genuine score tallies, plus
 * versioned (de)serialization that validates restored data and resets only what
 * is invalid. No timers or storage here, so it is fully testable.
 */
import { type Board, type Difficulty, type Player, currentPlayer, emptyBoard, evaluate, other, play } from './engine'

export type Mode = 'computer' | 'two-player'
export type Locale = 'ar' | 'en'

export interface Settings {
  mode: Mode
  difficulty: Difficulty
  /** Computer mode: the symbol the human plays. X always moves first. */
  humanSymbol: Player
  sound: boolean
  locale: Locale
}

export interface Tally { win: number; loss: number; draw: number }

export interface Scores {
  /** Keyed by difficulty then human symbol. win/loss are from the human's view. */
  computer: Record<Difficulty, Record<Player, Tally>>
  /** Local two-player totals. */
  twoPlayer: { xWins: number; oWins: number; draws: number }
}

export interface GameState {
  settings: Settings
  board: Board
  /** True once the finished round on the board has been added to the scores. */
  counted: boolean
  scores: Scores
}

export const STORAGE_VERSION = 1

export const DEFAULT_SETTINGS: Settings = {
  mode: 'computer',
  difficulty: 'normal',
  humanSymbol: 'X',
  sound: false,
  locale: 'ar',
}

const emptyTally = (): Tally => ({ win: 0, loss: 0, draw: 0 })

export function emptyScores(): Scores {
  return {
    computer: {
      easy: { X: emptyTally(), O: emptyTally() },
      normal: { X: emptyTally(), O: emptyTally() },
      hard: { X: emptyTally(), O: emptyTally() },
    },
    twoPlayer: { xWins: 0, oWins: 0, draws: 0 },
  }
}

export function initialState(locale: Locale = 'ar'): GameState {
  return { settings: { ...DEFAULT_SETTINGS, locale }, board: emptyBoard(), counted: false, scores: emptyScores() }
}

/** In computer mode, whether it is the computer's turn right now. */
export function computerToMove(state: GameState): boolean {
  if (state.settings.mode !== 'computer') return false
  if (evaluate(state.board).over) return false
  return currentPlayer(state.board) === other(state.settings.humanSymbol)
}

/** Fold a finished round into the scores exactly once. Returns the same state when nothing is due. */
export function tally(state: GameState): GameState {
  const outcome = evaluate(state.board)
  if (!outcome.over || state.counted) return state
  const scores: Scores = structuredClonePolyfill(state.scores)
  if (state.settings.mode === 'computer') {
    const bucket = scores.computer[state.settings.difficulty][state.settings.humanSymbol]
    if (outcome.draw) bucket.draw++
    else if (outcome.winner === state.settings.humanSymbol) bucket.win++
    else bucket.loss++
  } else {
    if (outcome.draw) scores.twoPlayer.draws++
    else if (outcome.winner === 'X') scores.twoPlayer.xWins++
    else scores.twoPlayer.oWins++
  }
  return { ...state, scores, counted: true }
}

/**
 * Play at `index` for whoever's turn it is, rejecting illegal and post-completion
 * moves, then tally the result. Returns the unchanged state for an invalid move
 * so callers never double-count or corrupt the board.
 */
export function applyMove(state: GameState, index: number): GameState {
  const outcome = evaluate(state.board)
  if (outcome.over || index < 0 || index > 8 || state.board[index] !== null) return state
  const player = currentPlayer(state.board)
  const next: GameState = { ...state, board: play(state.board, index, player) }
  return tally(next)
}

/** Start a fresh round on the same settings. */
export function newRound(state: GameState): GameState {
  return { ...state, board: emptyBoard(), counted: false }
}

/** A round is worth confirming before replacing: at least one move made and not finished. */
export function roundInProgress(state: GameState): boolean {
  return state.board.some((c) => c !== null) && !evaluate(state.board).over
}

/**
 * Change settings. Changes that alter how the current round plays (mode,
 * difficulty, symbol) start a fresh round; sound/locale leave the board alone.
 */
export function applySettings(state: GameState, patch: Partial<Settings>): GameState {
  const settings = { ...state.settings, ...patch }
  const restart = (['mode', 'difficulty', 'humanSymbol'] as const).some((key) => patch[key] !== undefined && patch[key] !== state.settings[key])
  const base = { ...state, settings }
  return restart ? newRound(base) : base
}

export function resetScores(state: GameState): GameState {
  return { ...state, scores: emptyScores() }
}

// ── Persistence ────────────────────────────────────────────────────────────

interface Persisted {
  version: number
  settings: Settings
  board: Board
  counted: boolean
  scores: Scores
}

export function serialize(state: GameState): string {
  const data: Persisted = { version: STORAGE_VERSION, settings: state.settings, board: state.board, counted: state.counted, scores: state.scores }
  return JSON.stringify(data)
}

const isPlayer = (v: unknown): v is Player => v === 'X' || v === 'O'
const isTally = (v: any): v is Tally => v && [v.win, v.loss, v.draw].every((n) => Number.isInteger(n) && n >= 0)

function validBoard(value: unknown): Board | null {
  if (!Array.isArray(value) || value.length !== 9) return null
  const board = value.map((c) => (isPlayer(c) ? c : null)) as Board
  // Reject counts that no sequence of legal alternating moves could produce.
  const x = board.filter((c) => c === 'X').length
  const o = board.filter((c) => c === 'O').length
  if (x < o || x > o + 1) return null
  return board
}

function validSettings(value: any, locale: Locale): Settings {
  const v = value ?? {}
  return {
    mode: v.mode === 'two-player' ? 'two-player' : 'computer',
    difficulty: (['easy', 'normal', 'hard'] as const).includes(v.difficulty) ? v.difficulty : DEFAULT_SETTINGS.difficulty,
    humanSymbol: isPlayer(v.humanSymbol) ? v.humanSymbol : 'X',
    sound: v.sound === true,
    locale: v.locale === 'ar' || v.locale === 'en' ? v.locale : locale,
  }
}

function validScores(value: any): Scores {
  const scores = emptyScores()
  const src = value ?? {}
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    for (const symbol of ['X', 'O'] as const) {
      const candidate = src.computer?.[difficulty]?.[symbol]
      if (isTally(candidate)) scores.computer[difficulty][symbol] = { win: candidate.win, loss: candidate.loss, draw: candidate.draw }
    }
  }
  const tp = src.twoPlayer
  if (tp && [tp.xWins, tp.oWins, tp.draws].every((n: unknown) => Number.isInteger(n) && (n as number) >= 0)) {
    scores.twoPlayer = { xWins: tp.xWins, oWins: tp.oWins, draws: tp.draws }
  }
  return scores
}

/**
 * Rebuild game state from stored text. Invalid or missing pieces fall back to
 * defaults individually; a wrong version or unparsable text yields a clean start.
 * Only this game's own key is ever read; no other storage is a recovery source.
 */
export function deserialize(raw: string | null, locale: Locale = 'ar'): GameState {
  if (!raw) return initialState(locale)
  let data: any
  try { data = JSON.parse(raw) } catch { return initialState(locale) }
  if (!data || data.version !== STORAGE_VERSION) return initialState(locale)
  const settings = validSettings(data.settings, locale)
  const board = validBoard(data.board) ?? emptyBoard()
  const scores = validScores(data.scores)
  // If the stored board is already finished, trust the stored counted flag so a
  // reload neither re-tallies nor drops a legitimately counted round.
  const counted = evaluate(board).over ? data.counted === true : false
  return { settings, board, counted, scores }
}

function structuredClonePolyfill<T>(value: T): T {
  return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value))
}
