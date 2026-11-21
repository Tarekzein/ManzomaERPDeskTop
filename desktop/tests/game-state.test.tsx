import { describe, expect, it } from 'vitest'
import { emptyBoard } from '../src/renderer/game/engine'
import {
  type GameState, applyMove, applySettings, computerToMove, deserialize, initialState, newRound, resetScores, roundInProgress, serialize, tally,
} from '../src/renderer/game/state'

const playAll = (state: GameState, moves: number[]) => moves.reduce(applyMove, state)

describe('game state', () => {
  it('defaults to computer play, Normal, human X and muted sound', () => {
    expect(initialState().settings).toMatchObject({ mode: 'computer', difficulty: 'normal', humanSymbol: 'X', sound: false })
  })
  it('follows the provided first-use locale', () => {
    expect(initialState('en').settings.locale).toBe('en')
  })

  it('rejects occupied-cell moves without changing state', () => {
    const s = applyMove(initialState(), 4)
    expect(applyMove(s, 4)).toBe(s)
  })

  it('rejects moves after the round is complete', () => {
    // Two-player X wins on the top row.
    const s = playAll(applySettings(initialState(), { mode: 'two-player' }), [0, 3, 1, 4, 2])
    expect(s.board.slice(0, 3)).toEqual(['X', 'X', 'X'])
    expect(applyMove(s, 8)).toBe(s)
  })

  it('counts a finished round exactly once', () => {
    const s = playAll(applySettings(initialState(), { mode: 'two-player' }), [0, 3, 1, 4, 2])
    expect(s.scores.twoPlayer).toEqual({ xWins: 1, oWins: 0, draws: 0 })
    expect(s.counted).toBe(true)
    // Re-tallying or replaying an illegal move must not double count.
    expect(tally(s).scores.twoPlayer.xWins).toBe(1)
    expect(applyMove(s, 8).scores.twoPlayer.xWins).toBe(1)
  })

  it('records computer results per difficulty and human symbol, from the human view', () => {
    // Human X wins on hard? Construct a human-win board directly on easy.
    let s = applySettings(initialState(), { difficulty: 'easy', humanSymbol: 'X' })
    s = playAll(s, [0, 3, 1, 4, 2]) // X (human) completes the top row
    expect(s.scores.computer.easy.X).toEqual({ win: 1, loss: 0, draw: 0 })
    expect(s.scores.computer.normal.X).toEqual({ win: 0, loss: 0, draw: 0 })
  })

  it('records a human loss and a draw', () => {
    let s = applySettings(initialState(), { humanSymbol: 'O' })
    s = playAll(s, [0, 3, 1, 4, 2]) // X (computer) wins
    expect(s.scores.computer.normal.O.loss).toBe(1)
    let d = applySettings(initialState(), { mode: 'two-player' })
    d = playAll(d, [0, 1, 2, 4, 3, 5, 7, 6, 8]) // X O X / X O O / O X X  → draw
    expect(d.board.every((c) => c !== null)).toBe(true)
    expect(d.scores.twoPlayer.draws).toBe(1)
  })

  it('knows when the computer is to move', () => {
    expect(computerToMove(initialState())).toBe(false) // human X moves first
    expect(computerToMove(applySettings(initialState(), { humanSymbol: 'O' }))).toBe(true) // computer opens as X
    expect(computerToMove(applySettings(initialState(), { mode: 'two-player' }))).toBe(false)
  })

  it('restarts the round when play-affecting settings change, but not for sound or locale', () => {
    const mid = applyMove(initialState(), 4)
    expect(roundInProgress(mid)).toBe(true)
    expect(applySettings(mid, { difficulty: 'hard' }).board).toEqual(emptyBoard())
    expect(applySettings(mid, { humanSymbol: 'O' }).board).toEqual(emptyBoard())
    expect(applySettings(mid, { sound: true }).board[4]).toBe('X')
    expect(applySettings(mid, { locale: 'en' }).board[4]).toBe('X')
    // Re-applying the same value is not a change.
    expect(applySettings(mid, { difficulty: 'normal' }).board[4]).toBe('X')
  })

  it('new round clears the board and the counted flag but keeps scores', () => {
    const won = playAll(applySettings(initialState(), { mode: 'two-player' }), [0, 3, 1, 4, 2])
    const next = newRound(won)
    expect(next.board).toEqual(emptyBoard())
    expect(next.counted).toBe(false)
    expect(next.scores.twoPlayer.xWins).toBe(1)
  })

  it('resets scores without touching the board', () => {
    const won = playAll(applySettings(initialState(), { mode: 'two-player' }), [0, 3, 1, 4, 2])
    const cleared = resetScores(won)
    expect(cleared.scores.twoPlayer).toEqual({ xWins: 0, oWins: 0, draws: 0 })
    expect(cleared.board).toEqual(won.board)
  })
})

describe('game persistence', () => {
  it('round-trips settings, match and scores', () => {
    const s = playAll(applySettings(initialState(), { difficulty: 'hard', sound: true, locale: 'en' }), [4])
    expect(deserialize(serialize(s))).toEqual(s)
  })

  it('does not re-tally a counted finished round after reload', () => {
    const won = playAll(applySettings(initialState(), { mode: 'two-player' }), [0, 3, 1, 4, 2])
    const restored = deserialize(serialize(won))
    expect(restored.counted).toBe(true)
    expect(tally(restored).scores.twoPlayer.xWins).toBe(1)
  })

  it('starts clean for missing, unparsable or wrong-version data', () => {
    expect(deserialize(null, 'en')).toEqual(initialState('en'))
    expect(deserialize('{not json', 'en')).toEqual(initialState('en'))
    expect(deserialize(JSON.stringify({ version: 99, settings: { mode: 'two-player' } }), 'en')).toEqual(initialState('en'))
  })

  it('resets only invalid pieces', () => {
    const raw = JSON.stringify({
      version: 1,
      settings: { mode: 'two-player', difficulty: 'impossible', humanSymbol: 'Z', sound: 'yes', locale: 'fr' },
      board: ['X', 'X', 'X', 'X', null, null, null, null, null], // 4 X, 0 O: impossible
      counted: true,
      scores: { computer: { hard: { X: { win: 2, loss: 0, draw: 1 }, O: { win: -1, loss: 0, draw: 0 } } }, twoPlayer: { xWins: 3, oWins: 1, draws: 'x' } },
    })
    const s = deserialize(raw, 'ar')
    expect(s.settings).toEqual({ mode: 'two-player', difficulty: 'normal', humanSymbol: 'X', sound: false, locale: 'ar' })
    expect(s.board).toEqual(emptyBoard())
    expect(s.counted).toBe(false) // board reset, so nothing counted
    expect(s.scores.computer.hard.X).toEqual({ win: 2, loss: 0, draw: 1 })
    expect(s.scores.computer.hard.O).toEqual({ win: 0, loss: 0, draw: 0 })
    expect(s.scores.twoPlayer).toEqual({ xWins: 0, oWins: 0, draws: 0 })
  })
})
