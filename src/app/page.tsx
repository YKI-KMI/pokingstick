'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { Palette, RotateCcw, Spade, Users } from 'lucide-react'
import { ActionBar } from '@/components/ActionBar'
import { AnalysisPanel } from '@/components/AnalysisPanel'
import { PokerTable } from '@/components/PokerTable'
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  applyAction,
  createTable,
  decideAction,
  playOut,
  playStyleLabel,
  sessionStats,
  startHand,
  type Action,
  type TableState,
} from '@/lib/gameEngine'

const subscribe = () => () => undefined
const getSnapshot = () => true
const getServerSnapshot = () => false

const START_PLAYERS = 6
const START_IDEALITY = 0.65
const AI_THINK_MS = 620

const money = (value: number): string => value.toLocaleString('en-US')

function SessionCard({ state, ideality }: { state: TableState; ideality: number }) {
  const stats = sessionStats(state)
  const hero = state.seats[0]
  return (
    <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">session</h2>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
          hand #{state.handNo}
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="text-xs text-slate-400">your stack</span>
        <span className="font-mono text-lg tabular-nums text-emerald-200">{money(hero.stack)}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-white/5 bg-black/25 px-2 py-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">net</span>
          <div
            className={`font-mono text-sm tabular-nums ${stats.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}
          >
            {stats.net >= 0 ? '+' : ''}
            {money(stats.net)}
          </div>
        </div>
        <div className="rounded-lg border border-white/5 bg-black/25 px-2 py-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">hands</span>
          <div className="font-mono text-sm tabular-nums text-slate-100">{stats.hands}</div>
        </div>
      </div>
      <div className="mt-3 flex justify-between border-t border-white/5 pt-2 font-mono text-[10px] text-slate-500">
        <span>opponents</span>
        <span className="text-slate-400">
          {state.seats.length - 1} · {playStyleLabel(ideality)} {Math.round(ideality * 100)}%
        </span>
      </div>
    </section>
  )
}

function HandLog({ state }: { state: TableState }) {
  const entries = state.log.slice(-12).reverse()
  return (
    <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">hand log</h2>
      <ol className="mt-2 space-y-1">
        {entries.length === 0 && <li className="font-mono text-[10px] text-slate-600">no action yet</li>}
        {entries.map((entry) => (
          <li key={entry.id} className="flex gap-2 font-mono text-[10px] leading-relaxed">
            <span className="w-14 shrink-0 uppercase tracking-[0.08em] text-slate-600">{entry.street}</span>
            <span className="text-slate-400">{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function Page() {
  const mounted = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [players, setPlayers] = useState(START_PLAYERS)
  const [ideality, setIdeality] = useState(START_IDEALITY)
  const [table, setTable] = useState<TableState>(() => createTable({ players: START_PLAYERS }))
  const [tab, setTab] = useState<'table' | 'analysis'>('table')
  const [fourColor, setFourColor] = useState(false)

  useEffect(() => {
    if (table.phase !== 'betting' || table.toAct === null) return
    const seatIndex = table.toAct
    const actor = table.seats[seatIndex]
    if (!actor || actor.isHero) return

    const timer = setTimeout(() => {
      setTable(applyAction(table, seatIndex, decideAction(table, seatIndex, ideality)))
    }, AI_THINK_MS)

    return () => clearTimeout(timer)
  }, [table, ideality])

  function newGame(nextPlayers = players) {
    setTable(createTable({ players: nextPlayers }))
  }

  function changePlayers(value: number) {
    setPlayers(value)
    newGame(value)
  }

  function act(action: Action) {
    if (table.toAct === null) return
    setTable(applyAction(table, table.toAct, action))
  }

  function nextHand() {
    const alive = table.seats.filter((seat) => seat.stack > 0).length
    setTable(alive >= 2 && table.seats[0].stack > 0 ? startHand(table) : createTable({ players }))
  }

  function fastForward() {
    setTable(playOut(table, ideality))
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-felt-950/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-300/25 bg-emerald-400/10">
                <Spade className="h-4 w-4 text-emerald-300" />
              </span>
              <div className="leading-tight">
                <h1 className="text-sm font-semibold tracking-tight text-emerald-50">pokingstick</h1>
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-slate-500">
                  hold&apos;em table lab
                </p>
              </div>

              <nav
                role="tablist"
                aria-label="Views"
                className="ml-2 flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5"
              >
                {(['table', 'analysis'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    onClick={() => setTab(value)}
                    className={`rounded-md px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition ${
                      tab === value
                        ? 'bg-emerald-400/15 text-emerald-100 shadow-sm'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {value === 'table' ? 'Table' : 'Analysis'}
                  </button>
                ))}
              </nav>
            </div>

            <button
              type="button"
              onClick={() => newGame()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-300 transition hover:border-emerald-300/40 hover:text-emerald-100"
            >
              <RotateCcw className="h-3 w-3" /> New game
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/5 py-2">
            <label className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-slate-500" />
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">players</span>
              <input
                type="range"
                min={MIN_PLAYERS}
                max={MAX_PLAYERS}
                step={1}
                value={players}
                onChange={(event) => changePlayers(Number(event.target.value))}
                aria-label="Number of players"
                className="w-20 cursor-pointer accent-emerald-400 sm:w-24"
              />
              <span className="w-3 text-center font-mono text-xs tabular-nums text-emerald-200">{players}</span>
            </label>

            <label className="flex items-center gap-2">
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">
                opponent discipline
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(ideality * 100)}
                onChange={(event) => setIdeality(Number(event.target.value) / 100)}
                aria-label="Opponent discipline"
                className="w-24 cursor-pointer accent-emerald-400 sm:w-32"
              />
              <span className="w-24 font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-200/80">
                {Math.round(ideality * 100)}% · {playStyleLabel(ideality)}
              </span>
            </label>

            <button
              type="button"
              onClick={() => setFourColor((value) => !value)}
              aria-pressed={fourColor}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition ${
                fourColor
                  ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
              }`}
            >
              <Palette className="h-3.5 w-3.5" /> 4-color deck
            </button>
          </div>
        </div>
      </header>

      {mounted ? (
        <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-4 sm:px-6">
          {tab === 'table' ? (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
              <div className="space-y-3">
                <PokerTable state={table} fourColor={fourColor} />
                <ActionBar
                  key={`${table.handNo}-${table.street}-${table.currentBet}-${table.seats[0].bet}-${table.seats[0].stack}-${table.phase}`}
                  state={table}
                  onAction={act}
                  onNextHand={nextHand}
                  onNewGame={() => newGame()}
                  onFastForward={fastForward}
                />
              </div>
              <aside className="space-y-3">
                <SessionCard state={table} ideality={ideality} />
                <HandLog state={table} />
              </aside>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-felt-900/60 px-3 py-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  live inference · hand #{table.handNo} · {table.phase === 'complete' ? 'hand complete' : table.street}
                </p>
                <p className="font-mono text-[10px] text-slate-600">
                  figures refresh after every action, whether or not this tab is open
                </p>
              </div>
              <AnalysisPanel state={table} ideality={ideality} />
            </div>
          )}
        </main>
      ) : (
        <main className="grid min-h-[60vh] place-items-center">
          <div className="text-center">
            <Spade className="mx-auto h-6 w-6 animate-pulse text-emerald-400/60" />
            <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">shuffling up…</p>
          </div>
        </main>
      )}
    </div>
  )
}
