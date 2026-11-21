import { describe, expect, it } from 'vitest'
import { type Board, type Player, computerMove, currentPlayer, emptyBoard, evaluate, legalMoves, optimalMoves, other, play } from '../src/renderer/game/engine'

const b = (s: string): Board => s.split('').map((c) => (c === 'X' || c === 'O' ? c : null))

/** Every move computerMove can return for a board, across its random choices. */
function possibleMoves(board: Board, me: Player, difficulty: 'easy' | 'normal' | 'hard'): Set<number> {
  const seen = new Set<number>()
  for (let r = 0; r < 1; r += 0.01) {
    const move = computerMove(board, me, difficulty, () => r)
    if (move !== null) seen.add(move)
  }
  return seen
}

describe('tic-tac-toe rules', () => {
  it('detects all eight winning lines', () => {
    const lines = ['XXX......', '...XXX...', '......XXX', 'X..X..X..', '.X..X..X.', '..X..X..X', 'X...X...X', '..X.X.X..']
    for (const line of lines) expect(evaluate(b(line))).toMatchObject({ winner: 'X', over: true, draw: false })
  })
  it('reports the winning line', () => {
    expect(evaluate(b('OOO.XX.X.')).line).toEqual([0, 1, 2])
  })
  it('detects a draw only on a full board with no winner', () => {
    expect(evaluate(b('XOXXOOOXX'))).toMatchObject({ winner: null, over: true, draw: true })
    expect(evaluate(b('XOX......'))).toMatchObject({ over: false, draw: false })
  })
  it('lets X move first and alternates turns', () => {
    expect(currentPlayer(emptyBoard())).toBe('X')
    expect(currentPlayer(b('X........'))).toBe('O')
    expect(currentPlayer(b('XO.......'))).toBe('X')
  })
  it('rejects occupied and out-of-range cells', () => {
    expect(() => play(b('X........'), 0, 'O')).toThrow()
    expect(() => play(emptyBoard(), 9, 'X')).toThrow()
    expect(() => play(emptyBoard(), -1, 'X')).toThrow()
  })
  it('does not mutate the original board', () => {
    const board = emptyBoard()
    play(board, 4, 'X')
    expect(board.every((c) => c === null)).toBe(true)
  })
})

describe('computer difficulty', () => {
  it('returns null when no legal move remains', () => {
    for (const d of ['easy', 'normal', 'hard'] as const) expect(computerMove(b('XOXXOOOXX'), 'O', d)).toBeNull()
  })
  it('easy only ever plays legal moves', () => {
    const board = b('X.O.X....')
    for (const move of possibleMoves(board, 'O', 'easy')) expect(legalMoves(board)).toContain(move)
  })
  it('easy can choose a move that ignores an immediate win (it is random)', () => {
    // O can win at 2; easy should sometimes pick something else.
    expect(possibleMoves(b('OO.XX....'), 'O', 'easy').size).toBeGreaterThan(1)
  })
  it('normal takes an immediate win', () => {
    expect([...possibleMoves(b('OO.XX.X..'), 'O', 'normal')]).toEqual([2])
  })
  it('normal blocks an immediate opponent win when it cannot win', () => {
    // X threatens 0-1-2 at 2; O has no win.
    expect([...possibleMoves(b('XX..O....'), 'O', 'normal')]).toEqual([2])
  })
  it('normal prefers winning over blocking', () => {
    // O can win at 5 (3-4-5); X threatens 2. Winning comes first.
    expect([...possibleMoves(b('XX.OO.X..'), 'O', 'normal')]).toEqual([5])
  })
  it('normal plays randomly when there is nothing to win or block', () => {
    expect(possibleMoves(emptyBoard(), 'X', 'normal').size).toBeGreaterThan(1)
  })
  it('hard takes an immediate win and blocks a threat', () => {
    expect([...possibleMoves(b('OO.XX.X..'), 'O', 'hard')]).toEqual([2])
    expect([...possibleMoves(b('XX..O....'), 'O', 'hard')]).toEqual([2])
  })

  it('hard only ever picks from its exact optimal set', () => {
    const board = b('X...O....')
    const optimal = new Set(optimalMoves(board, 'X'))
    for (const move of possibleMoves(board, 'X', 'hard')) expect(optimal.has(move)).toBe(true)
  })

  /**
   * Exhaustive: explore every legal human choice at every human turn, and every
   * move in the hard computer's exact optimal set (it picks randomly among
   * them). No reachable line may end in a human win, for either human symbol.
   */
  for (const human of ['X', 'O'] as const) {
    it(`hard is unbeatable when the human plays ${human}`, () => {
      const computer = other(human)
      let terminal = 0
      const explore = (board: Board) => {
        const outcome = evaluate(board)
        if (outcome.over) {
          terminal++
          expect(outcome.winner, `human won on ${board.map((c) => c ?? '.').join('')}`).not.toBe(human)
          return
        }
        const turn = currentPlayer(board)
        if (turn === human) for (const move of legalMoves(board)) explore(play(board, move, human))
        else for (const move of optimalMoves(board, computer)) explore(play(board, move, computer))
      }
      explore(emptyBoard())
      expect(terminal).toBeGreaterThan(0)
    })
  }
})
