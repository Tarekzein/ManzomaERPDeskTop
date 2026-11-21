import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { type Player, currentPlayer, evaluate } from './engine'
import { type GameState, type Mode, type Settings, computerToMove, roundInProgress } from './state'
import { gameStore, useGame } from './store'
import { translator } from './i18n'

type Pending = { kind: 'replace'; run: () => void } | { kind: 'reset' } | null

/** Settings that restart the round; changing them mid-round needs confirmation. */
const PLAY_KEYS = ['mode', 'difficulty', 'humanSymbol'] as const

export function GameApp() {
  const game = useGame((s) => s.game)
  const thinking = useGame((s) => s.thinking)
  const notice = useGame((s) => s.notice)
  const { settings } = game
  const { t, rules } = useMemo(() => translator(settings.locale), [settings.locale])
  const [pending, setPending] = useState<Pending>(null)
  const [info, setInfo] = useState<'rules' | 'about' | null>(null)
  const outcome = evaluate(game.board)
  const store = gameStore().getState

  // Language and direction follow the game's own saved locale.
  useEffect(() => {
    document.documentElement.lang = settings.locale
    document.documentElement.dir = settings.locale === 'ar' ? 'rtl' : 'ltr'
    document.title = t('title')
  }, [settings.locale, t])

  // Pause computer turns while the window is hidden; resume exactly once when shown.
  useEffect(() => {
    const sync = () => store().setVisible(document.visibilityState === 'visible')
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [store])

  const guarded = (run: () => void) => (roundInProgress(store().game) ? setPending({ kind: 'replace', run }) : run())
  const startOver = () => guarded(() => store().startNewRound())
  const requestSettings = (patch: Partial<Settings>) => {
    const current = store().game.settings
    const restarts = PLAY_KEYS.some((key) => patch[key] !== undefined && patch[key] !== current[key])
    if (restarts) guarded(() => store().updateSettings(patch))
    else store().updateSettings(patch)
  }

  // Native game menu commands.
  const latest = useRef({ startOver, requestSettings })
  latest.current = { startOver, requestSettings }
  useEffect(() => window.arcade?.onMenu((command) => {
    if (command === 'new-round') latest.current.startOver()
    else if (command === 'reset-scores') setPending({ kind: 'reset' })
    else if (command === 'toggle-sound') latest.current.requestSettings({ sound: !store().game.settings.sound })
    else if (command === 'rules') setInfo('rules')
    else if (command === 'about-game') setInfo('about')
  }), [store])
  useEffect(() => window.arcade?.onNotice((n) => store().setNotice(n)), [store])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => store().setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice, store])

  const status = statusText(game, thinking, t)
  const finished = outcome.over

  return (
    <div className="arcade">
      <header className="arcade-top">
        <div className="arcade-brand">
          <BrandMark />
          <div>
            <h1>{t('title')}</h1>
            <p>{t('subtitle')}</p>
          </div>
        </div>
        <div className="arcade-tools">
          <button type="button" className="chip" aria-pressed={settings.sound} aria-label={t('soundToggle')} onClick={() => requestSettings({ sound: !settings.sound })}>
            <SoundIcon on={settings.sound} />
            <span>{settings.sound ? t('soundOn') : t('soundOff')}</span>
          </button>
          <button type="button" className="chip" lang={settings.locale === 'ar' ? 'en' : 'ar'} aria-label={t('languageLabel')} onClick={() => requestSettings({ locale: settings.locale === 'ar' ? 'en' : 'ar' })}>
            {t('language')}
          </button>
          <button type="button" className="chip" onClick={() => setInfo('rules')}>{t('rules')}</button>
        </div>
      </header>

      {notice && <div className="arcade-notice" role="status"><span>{t('retry')}</span><button type="button" className="chip" onClick={() => store().setNotice(null)}>{t('close')}</button></div>}

      <main className="arcade-main">
        <section className="arcade-play" aria-label={t('board')}>
          <p className={`arcade-status${outcome.winner ? ` win-${outcome.winner.toLowerCase()}` : outcome.draw ? ' draw' : ''}`} role="status" aria-live="polite">{status}</p>
          <PlayersBar t={t} />
          <BoardView t={t} />
          <div className="arcade-actions">
            <button type="button" className="btn-neon" onClick={startOver}>{finished ? t('rematch') : t('newRound')}</button>
          </div>
        </section>

        <aside className="arcade-side">
          <section className="panel" aria-labelledby="settings-title">
            <h2 id="settings-title">{t('settings')}</h2>
            <Segmented<Mode> legend={t('mode')} name="mode" value={settings.mode} onChange={(mode) => requestSettings({ mode })}
              options={[{ value: 'computer', label: t('vsComputer') }, { value: 'two-player', label: t('twoPlayers') }]} />
            {settings.mode === 'computer' && <>
              <Segmented legend={t('difficulty')} name="difficulty" value={settings.difficulty} onChange={(difficulty) => requestSettings({ difficulty })}
                options={[{ value: 'easy', label: t('easy') }, { value: 'normal', label: t('normal') }, { value: 'hard', label: t('hard') }]} />
              <Segmented<Player> legend={t('playAs')} name="symbol" value={settings.humanSymbol} onChange={(humanSymbol) => requestSettings({ humanSymbol })}
                options={[{ value: 'X', label: <Mark player="X" small /> , text: 'X' }, { value: 'O', label: <Mark player="O" small />, text: 'O' }]} />
            </>}
          </section>

          <Scores t={t} />
        </aside>
      </main>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === 'reset' ? t('confirmResetTitle') : t('confirmTitle')}
        body={pending?.kind === 'reset' ? t('confirmReset') : t('confirmReplace')}
        confirm={t('confirm')} cancel={t('cancel')}
        danger={pending?.kind === 'reset'}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const action = pending
          setPending(null)
          if (action?.kind === 'reset') store().clearScores()
          else action?.run()
        }}
      />

      <InfoDialog open={info !== null} title={info === 'about' ? t('title') : t('rules')} close={t('close')} onClose={() => setInfo(null)}>
        {info === 'about'
          ? <p>{t('aboutBody')}</p>
          : <ul className="rules">{rules().map((line) => <li key={line}>{line}</li>)}</ul>}
      </InfoDialog>
    </div>
  )
}

type T = ReturnType<typeof translator>['t']

function statusText(game: GameState, thinking: boolean, t: T): string {
  const outcome = evaluate(game.board)
  const { mode, humanSymbol } = game.settings
  if (outcome.draw) return t('draw')
  if (outcome.winner) {
    if (mode === 'two-player') return t('playerWins', { p: outcome.winner })
    return outcome.winner === humanSymbol ? t('youWin') : t('computerWins')
  }
  if (mode === 'computer') return thinking || computerToMove(game) ? t('computerThinking') : t('yourTurn')
  return t('turnOf', { p: currentPlayer(game.board) })
}

/**
 * Who plays which mark, and whose turn it is, at a glance. The live status
 * line above already announces turns, so this visual duplicate is hidden from
 * assistive technology.
 */
function PlayersBar({ t }: { t: T }) {
  const game = useGame((s) => s.game)
  const thinking = useGame((s) => s.thinking)
  const outcome = evaluate(game.board)
  const { mode, humanSymbol } = game.settings
  const turn = outcome.over ? null : currentPlayer(game.board)
  const name = (p: Player) => mode === 'two-player' ? t('player', { p }) : p === humanSymbol ? t('you') : t('computer')
  return (
    <div className="players" aria-hidden="true">
      {(['X', 'O'] as const).map((p) => {
        const state = outcome.winner === p ? ' winner' : turn === p ? ' active' : outcome.over ? ' faded' : ''
        const waiting = turn === p && mode === 'computer' && p !== humanSymbol && thinking
        return (
          <div key={p} className={`player player-${p.toLowerCase()}${state}`}>
            <Mark player={p} small />
            <span>{name(p)}</span>
            {waiting && <span className="thinking" aria-hidden><i /><i /><i /></span>}
          </div>
        )
      })}
    </div>
  )
}

function BoardView({ t }: { t: T }) {
  const game = useGame((s) => s.game)
  const thinking = useGame((s) => s.thinking)
  const outcome = evaluate(game.board)
  const [focus, setFocus] = useState(4)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const blocked = outcome.over || thinking || computerToMove(game)
  const winning = new Set(outcome.line ?? [])
  // Mark the most recent move (especially the computer's) so it is easy to spot.
  const previous = useRef(game.board)
  const [last, setLast] = useState<number | null>(null)
  useEffect(() => {
    const before = previous.current
    previous.current = game.board
    if (game.board.every((c) => c === null)) setLast(null)
    else {
      const placed = game.board.findIndex((c, i) => c !== null && c !== before[i])
      if (placed >= 0) setLast(placed)
    }
  }, [game.board])
  // Where a click would land: a faint preview of the mark about to be played.
  const preview = blocked ? undefined : currentPlayer(game.board).toLowerCase()

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const deltas: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
    let next: number | null = null
    if (event.key in deltas) {
      const [dr, dc] = deltas[event.key]
      const row = Math.min(2, Math.max(0, Math.floor(focus / 3) + dr))
      const col = Math.min(2, Math.max(0, (focus % 3) + dc))
      next = row * 3 + col
    } else if (event.key === 'Home') next = Math.floor(focus / 3) * 3
    else if (event.key === 'End') next = Math.floor(focus / 3) * 3 + 2
    if (next === null) return
    event.preventDefault()
    setFocus(next)
    refs.current[next]?.focus()
  }

  return (
    // The board never mirrors: cell 1 is top-left and arrows match the screen in both languages.
    <div className={`board${outcome.over ? ' over' : ''}`} role="grid" aria-label={t('board')} dir="ltr" data-preview={preview} onKeyDown={move}>
      {[0, 1, 2].map((row) => (
        <div role="row" className="board-row" key={row}>
          {[0, 1, 2].map((col) => {
            const index = row * 3 + col
            const cell = game.board[index]
            const unavailable = blocked || cell !== null
            const label = (cell ? t('cellTaken', { n: index + 1, p: cell }) : t('cellEmpty', { n: index + 1 })) + (winning.has(index) ? t('cellWinning') : '')
            return (
              <div role="gridcell" key={col} className="board-gridcell">
                <button
                  ref={(el) => { refs.current[index] = el }}
                  type="button"
                  className={`cell${cell ? ` cell-${cell.toLowerCase()}` : ''}${winning.has(index) ? ' win' : ''}${index === last && !outcome.over ? ' last' : ''}`}
                  tabIndex={index === focus ? 0 : -1}
                  aria-label={label}
                  aria-disabled={unavailable || undefined}
                  data-cell={index}
                  onFocus={() => setFocus(index)}
                  onClick={() => { if (!unavailable) gameStore().getState().play(index) }}
                >
                  {cell && <Mark player={cell} />}
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Scores({ t }: { t: T }) {
  const game = useGame((s) => s.game)
  const { mode, difficulty, humanSymbol } = game.settings
  if (mode === 'two-player') {
    const s = game.scores.twoPlayer
    return (
      <section className="panel" aria-labelledby="scores-title">
        <h2 id="scores-title">{t('scores')}</h2>
        <dl className="scores">
          <Score label={t('winsOf', { p: 'X' })} value={s.xWins} tone="x" />
          <Score label={t('draws')} value={s.draws} />
          <Score label={t('winsOf', { p: 'O' })} value={s.oWins} tone="o" />
        </dl>
        <ResetScores t={t} />
      </section>
    )
  }
  const s = game.scores.computer[difficulty][humanSymbol]
  return (
    <section className="panel" aria-labelledby="scores-title">
      <h2 id="scores-title">{t('scores')}</h2>
      <p className="scope">{t('scopeNote', { d: t(difficulty), p: humanSymbol })}</p>
      <dl className="scores">
        <Score label={t('you')} value={s.win} tone={humanSymbol === 'X' ? 'x' : 'o'} />
        <Score label={t('draws')} value={s.draw} />
        <Score label={t('computer')} value={s.loss} tone={humanSymbol === 'X' ? 'o' : 'x'} />
      </dl>
      <ResetScores t={t} />
    </section>
  )
}

function ResetScores({ t }: { t: T }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="link" onClick={() => setOpen(true)}>{t('resetScores')}</button>
    <ConfirmDialog open={open} title={t('confirmResetTitle')} body={t('confirmReset')} confirm={t('confirm')} cancel={t('cancel')} danger
      onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); gameStore().getState().clearScores() }} />
  </>
}

function Score({ label, value, tone }: { label: string; value: number; tone?: 'x' | 'o' }) {
  return <div className={`score${tone ? ` score-${tone}` : ''}`}><dt>{label}</dt><dd>{value}</dd></div>
}

function Segmented<V extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: V; options: { value: V; label: ReactNode; text?: string }[]; onChange: (value: V) => void }) {
  return (
    <fieldset className="segmented">
      <legend>{legend}</legend>
      <div className="segmented-options">
        {options.map((option) => (
          <label key={option.value} className={option.value === value ? 'selected' : undefined}>
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} aria-label={option.text} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])
  return ref
}

function ConfirmDialog({ open, title, body, confirm, cancel, danger, onConfirm, onCancel }: { open: boolean; title: string; body: string; confirm: string; cancel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const ref = useDialog(open)
  const titleId = useId()
  return (
    <dialog ref={ref} className="arcade-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onCancel() }}>
      <h2 id={titleId}>{title}</h2>
      <p>{body}</p>
      <div className="dialog-actions">
        <button type="button" className="chip" autoFocus onClick={onCancel}>{cancel}</button>
        <button type="button" className={danger ? 'btn-neon danger' : 'btn-neon'} onClick={onConfirm}>{confirm}</button>
      </div>
    </dialog>
  )
}

function InfoDialog({ open, title, close, onClose, children }: { open: boolean; title: string; close: string; onClose: () => void; children: ReactNode }) {
  const ref = useDialog(open)
  const titleId = useId()
  return (
    <dialog ref={ref} className="arcade-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose() }}>
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className="dialog-actions"><button type="button" className="btn-neon" autoFocus onClick={onClose}>{close}</button></div>
    </dialog>
  )
}

function Mark({ player, small }: { player: Player; small?: boolean }) {
  return player === 'X'
    ? <svg className={`mark mark-x${small ? ' small' : ''}`} viewBox="0 0 100 100" aria-hidden><path d="M24 24 L76 76" pathLength={1} /><path d="M76 24 L24 76" pathLength={1} /></svg>
    : <svg className={`mark mark-o${small ? ' small' : ''}`} viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="28" pathLength={1} /></svg>
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#12143a" stroke="#2b2f6b" strokeWidth="2" />
      <path d="M16 16 L30 30 M30 16 L16 30" stroke="#22e3ff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="41" cy="41" r="8" fill="none" stroke="#ff7a6b" strokeWidth="5" />
    </svg>
  )
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4z" />
      {on ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></> : <><path d="m22 9-6 6" /><path d="m16 9 6 6" /></>}
    </svg>
  )
}
