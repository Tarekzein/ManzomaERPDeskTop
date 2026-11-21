/**
 * Pure tic-tac-toe rules and computer play. No DOM, no storage, no timers:
 * everything here is deterministic given its inputs (the AI takes a random
 * source so it can be seeded in tests), which keeps the game logic verifiable.
 */

export type Player = 'X' | 'O'
export type Cell = Player | null
export type Board = Cell[] // length 9, index 0..8 row-major
export type Difficulty = 'easy' | 'normal' | 'hard'

export interface Outcome {
  /** The winner, or null for a draw or an unfinished game. */
  winner: Player | null
  /** The three winning cell indices, when there is a winner. */
  line: [number, number, number] | null
  /** True once the board is full or someone has won. */
  over: boolean
  /** True for a completed game with no winner. */
  draw: boolean
}

export const LINES: [number, number, number][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6], // diagonals
]

export function emptyBoard(): Board {
  return Array<Cell>(9).fill(null)
}

export function other(player: Player): Player {
  return player === 'X' ? 'O' : 'X'
}

/** X always moves first; whose turn it is follows from the counts on the board. */
export function currentPlayer(board: Board): Player {
  const x = board.filter((c) => c === 'X').length
  const o = board.filter((c) => c === 'O').length
  return x <= o ? 'X' : 'O'
}

export function evaluate(board: Board): Outcome {
  for (const line of LINES) {
    const [a, b, c] = line
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as Player, line, over: true, draw: false }
    }
  }
  const full = board.every((c) => c !== null)
  return { winner: null, line: null, over: full, draw: full }
}

export function legalMoves(board: Board): number[] {
  const moves: number[] = []
  for (let i = 0; i < 9; i++) if (board[i] === null) moves.push(i)
  return moves
}

/** Apply a move, returning a new board. Throws on an illegal move so callers never silently corrupt state. */
export function play(board: Board, index: number, player: Player): Board {
  if (index < 0 || index > 8 || board[index] !== null) throw new Error('Illegal move')
  const next = board.slice()
  next[index] = player
  return next
}

type Random = () => number

function pick<T>(items: T[], random: Random): T {
  return items[Math.floor(random() * items.length) % items.length]
}

function winningMove(board: Board, player: Player): number | null {
  for (const index of legalMoves(board)) {
    if (evaluate(play(board, index, player)).winner === player) return index
  }
  return null
}

/**
 * Optimal minimax with depth preference (win sooner, lose later), memoised by
 * board string. A hard computer playing this can never be beaten by legal play.
 */
function minimax(board: Board, player: Player, me: Player, memo: Map<string, { score: number; move: number }>): { score: number; move: number } {
  // Empty cells must keep their position in the key: Array#join renders null as
  // '' which would collapse distinct boards (and corrupt the memo) — use '.'.
  const key = board.map((c) => c ?? '.').join('') + player
  const cached = memo.get(key)
  if (cached) return cached
  const outcome = evaluate(board)
  if (outcome.over) {
    const score = outcome.winner === me ? 10 : outcome.winner ? -10 : 0
    return { score, move: -1 }
  }
  let best: { score: number; move: number } | null = null
  for (const index of legalMoves(board)) {
    const { score } = minimax(play(board, index, player), other(player), me, memo)
    // Prefer faster wins and slower losses by nudging toward the empty board.
    const adjusted = score > 0 ? score - 1 : score < 0 ? score + 1 : 0
    if (!best || (player === me ? adjusted > best.score : adjusted < best.score)) best = { score: adjusted, move: index }
  }
  const result = best ?? { score: 0, move: -1 }
  memo.set(key, result)
  return result
}

/**
 * Choose the computer's move for a difficulty. Returns null when there is no
 * legal move (a finished board). `random` defaults to Math.random; tests pass a
 * seeded source. Among several equally optimal hard moves, one is chosen at
 * random so the computer is not perfectly predictable while staying unbeatable.
 */
export function computerMove(board: Board, me: Player, difficulty: Difficulty, random: Random = Math.random): number | null {
  const moves = legalMoves(board)
  if (moves.length === 0) return null

  if (difficulty === 'easy') return pick(moves, random)

  if (difficulty === 'normal') {
    const win = winningMove(board, me)
    if (win !== null) return win
    const block = winningMove(board, other(me))
    if (block !== null) return block
    return pick(moves, random)
  }

  // Hard: pick randomly among all moves that share the optimal minimax score.
  const optimal = optimalMoves(board, me)
  return pick(optimal.length ? optimal : moves, random)
}

/**
 * Every move that is optimal for `me` under minimax (the exact set the hard
 * computer chooses from). Exported so tests can verify unbeatability
 * exhaustively instead of by sampling random choices.
 */
export function optimalMoves(board: Board, me: Player): number[] {
  const moves = legalMoves(board)
  if (moves.length === 0 || evaluate(board).over) return []
  const memo = new Map<string, { score: number; move: number }>()
  const best = minimax(board, me, me, memo)
  return moves.filter((index) => {
    const { score } = minimax(play(board, index, me), other(me), me, memo)
    const adjusted = score > 0 ? score - 1 : score < 0 ? score + 1 : 0
    return adjusted === best.score
  })
}
