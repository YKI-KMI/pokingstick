'use client'

import { useEffect, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ChevronRight, Layers, Palette, RotateCcw, Shuffle, Spade, Users } from 'lucide-react'
import { CardPicker, type PickerTarget } from '@/components/CardPicker'
import { EquityBar } from '@/components/EquityBar'
import { EmptyCardSlot, PlayingCard } from '@/components/PlayingCard'
import { drawRandom } from '@/lib/deck'
import { requestSimulation } from '@/lib/pokerClient'
import {
  DEFAULT_ITERATIONS,
  cardLabel,
  parseCards,
  type Card,
  type SimulationResult,
} from '@/lib/pokerEngine'

const STARTING_HERO = parseCards('Ah Kh')
const BOARD_LABELS = ['flop', 'flop', 'flop', 'turn', 'river'] as const
const BOARD_TITLES = ['Flop card', 'Flop card', 'Flop card', 'Turn card', 'River card'] as const
const MIN_PLAYERS = 2
const MAX_PLAYERS = 9

const pct = (value: number, digits = 1): string => `${value.toFixed(digits)}%`

function replaceOrAppend(cards: readonly Card[], index: number, card: Card): Card[] {
  const next = [...cards]
  if (index < next.length) next[index] = card
  else next.push(card)
  return next
}

const removeAt = (cards: readonly Card[], index: number): Card[] => cards.filter((_, slot) => slot !== index)

function ActionButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  primary,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  disabled?: boolean
  primary?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-30 ${
        primary
          ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-100 hover:bg-emerald-400/25'
          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07]'
      }`}
    >
      <Icon className="h-3 w-3" />
      {label}
    </button>
  )
}

function Metric({ label, value, dot }: { label: string; value: string; dot: string }) {
  return (
    <div className="rounded-lg border border-white/5 bg-black/25 px-2.5 py-2">
      <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
        <span className={`h-1 w-1 rounded-full ${dot}`} />
        {label}
      </span>
      <div className="mt-1 font-mono text-sm tabular-nums text-slate-100">{value}</div>
    </div>
  )
}

export default function TablePage() {
  const [hero, setHero] = useState<Card[]>(STARTING_HERO)
  const [board, setBoard] = useState<Card[]>([])
  const [villain, setVillain] = useState<Card[]>([])
  const [players, setPlayers] = useState(6)
  const [fourColor, setFourColor] = useState(false)
  const [picker, setPicker] = useState<PickerTarget | null>(null)
  const [solve, setSolve] = useState<{
    key: string
    result: SimulationResult | null
    error: string | null
  } | null>(null)
  const requestSeq = useRef(0)

  const opponents = Math.max(1, players - 1)
  const used = [...hero, ...board, ...villain]
  const boardValid = board.length === 0 || board.length >= 3
  const ready = hero.length === 2 && boardValid

  // Results are tagged with the table they were solved for, so a stale answer can
  // never be shown next to different cards.
  const stateKey = `${hero.join('.')}|${board.join('.')}|${villain.join('.')}|${players}`
  const solved = solve && solve.key === stateKey ? solve : null
  const result = ready ? (solved?.result ?? null) : null
  const error = ready ? (solved?.error ?? null) : null
  const pending = ready && solved === null

  useEffect(() => {
    if (hero.length !== 2 || !boardValid) {
      requestSeq.current += 1
      return
    }

    const seq = ++requestSeq.current
    const timer = setTimeout(() => {
      const villainHands =
        villain.length === 2
          ? Array.from({ length: opponents }, (_, seat) => (seat === 0 ? villain : null))
          : undefined

      requestSimulation({
        hero,
        board,
        opponents,
        villainHands,
        iterations: DEFAULT_ITERATIONS,
        potSize: 0,
        betToCall: 0,
      })
        .then((next) => {
          if (seq !== requestSeq.current) return
          setSolve({ key: stateKey, result: next, error: null })
        })
        .catch((cause: unknown) => {
          if (seq !== requestSeq.current) return
          setSolve({
            key: stateKey,
            result: null,
            error: cause instanceof Error ? cause.message : 'The simulation failed.',
          })
        })
    }, 140)

    return () => clearTimeout(timer)
  }, [hero, board, villain, players, opponents, boardValid, stateKey])

  function dealFlop() {
    if (board.length >= 3) return
    setBoard([...board, ...drawRandom([...hero, ...board, ...villain], 3 - board.length)])
  }

  function dealTurn() {
    if (board.length !== 3) return
    setBoard([...board, ...drawRandom([...hero, ...board, ...villain], 1)])
  }

  function dealRiver() {
    if (board.length !== 4) return
    setBoard([...board, ...drawRandom([...hero, ...board, ...villain], 1)])
  }

  function randomize() {
    const nextHero = drawRandom([], 2)
    setHero(nextHero)
    setBoard(drawRandom(nextHero, 3))
    setVillain([])
  }

  function reset() {
    setHero(STARTING_HERO)
    setBoard([])
    setVillain([])
  }

  function handlePick(card: Card) {
    if (!picker) return
    const { kind, index } = picker
    if (kind === 'hero') setHero((previous) => replaceOrAppend(previous, index, card))
    else if (kind === 'board') setBoard((previous) => replaceOrAppend(previous, index, card))
    else setVillain((previous) => replaceOrAppend(previous, index, card))
    setPicker(null)
  }

  function handleClear() {
    if (!picker) return
    const { kind, index } = picker
    if (kind === 'hero') setHero((previous) => removeAt(previous, index))
    else if (kind === 'board') setBoard((previous) => removeAt(previous, index))
    else setVillain((previous) => removeAt(previous, index))
    setPicker(null)
  }

  const boardSlotOpen = (index: number): boolean =>
    index < board.length || (board.length < 3 ? index < 3 : index === board.length)

  const canClear =
    picker !== null &&
    (picker.kind === 'hero'
      ? picker.index < hero.length
      : picker.kind === 'board'
        ? picker.index < board.length
        : picker.index < villain.length)

  const pickerTitle =
    picker === null
      ? ''
      : picker.kind === 'hero'
        ? `Hero card ${picker.index + 1}`
        : picker.kind === 'board'
          ? BOARD_TITLES[Math.min(picker.index, 4)]
          : `Villain card ${picker.index + 1}`

  const street =
    board.length === 0
      ? 'pre-flop'
      : board.length === 3
        ? 'flop'
        : board.length === 4
          ? 'turn'
          : board.length === 5
            ? 'river'
            : 'dealing flop'

  const hint =
    hero.length < 2
      ? 'pick two hole cards to begin'
      : !boardValid
        ? 'finish the flop to run the numbers'
        : null

  const handLabel = !ready ? '—' : (result?.currentHand?.name ?? 'Pre-flop')

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-felt-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-300/25 bg-emerald-400/10">
              <Spade className="h-4 w-4 text-emerald-300" />
            </span>
            <div className="leading-tight">
              <h1 className="text-sm font-semibold tracking-tight text-emerald-50">pokingstick</h1>
              <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-slate-500">
                hold&apos;em probability lab
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFourColor((value) => !value)}
              aria-pressed={fourColor}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition ${
                fourColor
                  ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              4-color deck
            </button>

            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
              <Users className="h-3.5 w-3.5 text-slate-500" />
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">players</span>
              <input
                type="range"
                min={MIN_PLAYERS}
                max={MAX_PLAYERS}
                step={1}
                value={players}
                onChange={(event) => setPlayers(Number(event.target.value))}
                aria-label="Number of players at the table"
                className="w-20 cursor-pointer accent-emerald-400 sm:w-24"
              />
              <span className="w-2.5 text-center font-mono text-xs tabular-nums text-emerald-200">{players}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pb-14 pt-5 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
          <section className="felt-table overflow-hidden rounded-2xl border border-emerald-300/10 shadow-[0_35px_70px_-40px_rgba(0,0,0,0.95)]">
            <div className="relative px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-300/60">{street}</span>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">
                    <Users className="h-3 w-3" />
                    {players} seats
                  </span>
                  <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">
                    <span className="h-1 w-1 rounded-full bg-emerald-400" />
                    {opponents} random {opponents === 1 ? 'hand' : 'hands'}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-col items-center">
                <div className="flex flex-col items-center">
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500">villain</span>
                  <div className="mt-1.5 flex gap-1.5">
                    {[0, 1].map((index) => {
                      const card = villain.at(index)
                      return card === undefined ? (
                        <EmptyCardSlot
                          key={`villain-slot-${index}`}
                          size="sm"
                          label={`Pick villain card ${index + 1}`}
                          onClick={() => setPicker({ kind: 'villain', index })}
                        />
                      ) : (
                        <PlayingCard
                          key={`villain-${card}`}
                          card={card}
                          size="sm"
                          fourColor={fourColor}
                          onClick={() => setPicker({ kind: 'villain', index })}
                        />
                      )
                    })}
                  </div>
                </div>

                <div className="mt-7 flex items-start justify-center gap-1.5 sm:gap-2">
                  {BOARD_LABELS.map((label, index) => {
                    const card = board.at(index)
                    const open = boardSlotOpen(index)
                    return (
                      <div
                        key={`board-${index}`}
                        className={`flex flex-col items-center gap-1.5 ${index === 3 ? 'ml-1.5 sm:ml-4' : ''}`}
                      >
                        {card !== undefined ? (
                          <PlayingCard
                            key={`board-card-${card}`}
                            card={card}
                            size="md"
                            fourColor={fourColor}
                            onClick={() => setPicker({ kind: 'board', index })}
                          />
                        ) : (
                          <EmptyCardSlot
                            key={`board-slot-${index}`}
                            size="md"
                            label={`Pick ${BOARD_TITLES[index].toLowerCase()}`}
                            onClick={open ? () => setPicker({ kind: 'board', index }) : undefined}
                          />
                        )}
                        <span
                          className={`font-mono text-[8px] uppercase tracking-[0.16em] ${
                            card === undefined ? 'text-slate-600' : 'text-emerald-300/70'
                          }`}
                        >
                          {label}
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-6 flex flex-col items-center">
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-emerald-300/70">hero</span>
                  <div className="mt-1.5 flex gap-2">
                    {[0, 1].map((index) => {
                      const card = hero.at(index)
                      return card === undefined ? (
                        <EmptyCardSlot
                          key={`hero-slot-${index}`}
                          size="lg"
                          label={`Pick hero card ${index + 1}`}
                          onClick={() => setPicker({ kind: 'hero', index })}
                        />
                      ) : (
                        <PlayingCard
                          key={`hero-${card}`}
                          card={card}
                          size="lg"
                          fourColor={fourColor}
                          onClick={() => setPicker({ kind: 'hero', index })}
                        />
                      )
                    })}
                  </div>
                  <p className="mt-2 font-mono text-[10px] tabular-nums text-slate-500">
                    {ready
                      ? `${handLabel.toLowerCase()} · click any card to change it`
                      : 'pick two hole cards to begin'}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 border-t border-white/5 pt-4">
                <ActionButton icon={Layers} label="Deal flop" onClick={dealFlop} disabled={board.length >= 3} primary />
                <ActionButton icon={ChevronRight} label="Deal turn" onClick={dealTurn} disabled={board.length !== 3} />
                <ActionButton icon={ChevronRight} label="Deal river" onClick={dealRiver} disabled={board.length !== 4} />
                <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
                <ActionButton icon={Shuffle} label="Randomize" onClick={randomize} />
                <ActionButton icon={RotateCcw} label="Reset" onClick={reset} />
              </div>

              {hint && (
                <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200/70">
                  {hint}
                </p>
              )}
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">live equity</h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] ${
                    pending
                      ? 'border-amber-300/30 bg-amber-300/10 text-amber-200'
                      : 'border-emerald-300/20 bg-emerald-300/5 text-emerald-300/70'
                  }`}
                >
                  <span
                    className={`h-1 w-1 rounded-full ${pending ? 'animate-pulse bg-amber-300' : 'bg-emerald-400'}`}
                  />
                  {pending ? 'solving' : result ? (result.mode === 'exhaustive' ? 'exact' : 'monte carlo') : 'idle'}
                </span>
              </div>

              <div className="mt-3 flex items-end gap-1">
                <span className="font-mono text-[42px] leading-none tracking-tight tabular-nums text-emerald-200">
                  {result ? result.equityPct.toFixed(1) : '—'}
                </span>
                <span className="pb-1 text-sm text-slate-500">%</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                pot share against {opponents} random {opponents === 1 ? 'hand' : 'hands'}
                {villain.length === 2 ? ' · villain 1 known' : ''}
              </p>

              <div className="mt-4">
                <EquityBar
                  winPct={result?.winPct ?? 0}
                  tiePct={result?.tiePct ?? 0}
                  lossPct={result?.lossPct ?? 100}
                  pending={pending}
                />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <Metric label="win" value={result ? pct(result.winPct, 2) : '—'} dot="bg-emerald-400" />
                <Metric label="tie" value={result ? pct(result.tiePct, 2) : '—'} dot="bg-amber-400" />
                <Metric label="loss" value={result ? pct(result.lossPct, 2) : '—'} dot="bg-rose-400" />
              </div>

              {error && (
                <p className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                  {error}
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-5">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">table read</h2>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="text-base text-emerald-50">{handLabel}</span>
                <span className="font-mono text-[10px] text-slate-500">
                  {hero.length === 2 ? hero.map(cardLabel).join(' ') : '—'}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">outs</span>
                <span className="font-mono text-sm tabular-nums text-emerald-200">
                  {result?.outs.available ? result.outs.total : '—'}
                </span>
              </div>
              {result?.outs.available ? (
                <div className="mt-2 space-y-1">
                  {result.outs.groups.map((group) => (
                    <div
                      key={group.category}
                      className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-400"
                    >
                      <span>{group.name}</span>
                      <span className="text-slate-500">{group.cards.length} cards</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
                  {result?.outs.reason ?? 'Deal a flop to count outs.'}
                </p>
              )}

              <div className="mt-4 space-y-1 border-t border-white/5 pt-3 font-mono text-[10px] text-slate-500">
                <div className="flex justify-between gap-2">
                  <span>engine</span>
                  <span className="text-slate-400">
                    {result ? (result.mode === 'exhaustive' ? 'exhaustive' : 'monte carlo') : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>samples</span>
                  <span className="tabular-nums text-slate-400">
                    {result ? result.simulations.toLocaleString('en-US') : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>solve time</span>
                  <span className="tabular-nums text-slate-400">
                    {result ? `${result.elapsedMs.toFixed(0)} ms` : '—'}
                  </span>
                </div>
              </div>
            </section>
          </aside>
        </div>

        <p className="mt-6 text-center font-mono text-[10px] text-slate-600">
          every number is computed locally in a web worker · nothing leaves your browser
        </p>
      </main>

      <CardPicker
        target={picker}
        title={pickerTitle}
        used={used}
        fourColor={fourColor}
        canClear={canClear}
        onPick={handlePick}
        onClear={handleClear}
        onClose={() => setPicker(null)}
      />
    </div>
  )
}
