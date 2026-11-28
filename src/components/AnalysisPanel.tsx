'use client'

import { useEffect, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { potOf, playStyleLabel, sessionStats, type TableState } from '@/lib/gameEngine'
import { requestSimulation } from '@/lib/pokerClient'
import { cardLabel, type SimulationResult } from '@/lib/pokerEngine'
import { EquityBar } from './EquityBar'

const pct = (value: number, digits = 1): string => `${value.toFixed(digits)}%`
const money = (value: number): string => value.toLocaleString('en-US')

function analysisKey(state: TableState): string {
  const live = state.seats.filter(
    (seat) => seat.id !== 0 && !seat.folded && !seat.sittingOut && seat.hole.length === 2,
  )
  return [
    state.handNo,
    state.street,
    state.board.join('.'),
    state.seats[0].bet,
    state.currentBet,
    live.map((seat) => `${seat.id}:${seat.revealed ? seat.hole.join('.') : '-'}`).join(','),
  ].join('|')
}

export function AnalysisPanel({ state, ideality }: { state: TableState; ideality: number }) {
  const [solve, setSolve] = useState<{
    key: string
    result: SimulationResult | null
    error: string | null
  } | null>(null)
  const sequence = useRef(0)

  useEffect(() => {
    const hero = state.seats[0]
    if (hero.hole.length !== 2) return
    const board = state.board
    if (board.length !== 0 && board.length !== 3 && board.length !== 4 && board.length !== 5) return

    const live = state.seats.filter(
      (seat) => seat.id !== 0 && !seat.folded && !seat.sittingOut && seat.hole.length === 2,
    )
    const opponents = Math.max(1, Math.min(8, live.length))
    const villainHands = live.some((seat) => seat.revealed)
      ? Array.from({ length: opponents }, (_, index) => (live[index]?.revealed ? live[index].hole : null))
      : undefined

    const key = analysisKey(state)
    const requestId = ++sequence.current
    const timer = setTimeout(() => {
      requestSimulation({
        hero: hero.hole,
        board,
        opponents,
        villainHands,
        iterations: 12000,
        potSize: potOf(state),
        betToCall: Math.max(0, state.currentBet - hero.bet),
        exhaustive: true,
      })
        .then((result) => {
          if (requestId === sequence.current) setSolve({ key, result, error: null })
        })
        .catch((cause: unknown) => {
          if (requestId === sequence.current) {
            setSolve({
              key,
              result: null,
              error: cause instanceof Error ? cause.message : 'The simulation failed.',
            })
          }
        })
    }, 220)

    return () => clearTimeout(timer)
  }, [state])

  const payload = solve && solve.key === analysisKey(state) ? solve : null
  const solved = payload?.result ?? null
  const solveError = payload?.error ?? null
  const stats = sessionStats(state)
  const hero = state.seats[0]
  const liveOpponents = state.seats.filter(
    (seat) => seat.id !== 0 && !seat.folded && !seat.sittingOut && seat.hole.length === 2,
  )
  const toCall = Math.max(0, state.currentBet - hero.bet)
  const potOdds = solved?.potOdds
  const chartData = (solved?.handCategories ?? [])
    .filter((row) => row.heroPct + row.opponentPct >= 0.05)
    .map((row) => ({
      name: row.name,
      hero: Number(row.heroPct.toFixed(2)),
      opponent: Number(row.opponentPct.toFixed(2)),
    }))
    .reverse()

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">live equity</h2>
          <span
            className={`font-mono text-[9px] uppercase tracking-[0.14em] ${
              solveError ? 'text-rose-300' : 'text-emerald-300/60'
            }`}
          >
            {solved ? (solved.mode === 'exhaustive' ? 'exact' : 'monte carlo') : solveError ? 'error' : 'solving'}
          </span>
        </div>
        <div className="mt-2 flex items-end gap-1">
          <span className="font-mono text-[38px] leading-none tabular-nums text-emerald-200">
            {solved ? solved.equityPct.toFixed(1) : '—'}
          </span>
          <span className="pb-1 text-xs text-slate-500">%</span>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          {solved?.currentHand ? `current hand: ${solved.currentHand.name}` : 'pre-flop'} · vs{' '}
          {liveOpponents.length} live {liveOpponents.length === 1 ? 'hand' : 'hands'}
        </p>
        {solveError && (
          <p className="mt-2 rounded-md border border-rose-300/30 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-200">
            {solveError}
          </p>
        )}
        <div className="mt-3">
          <EquityBar
            winPct={solved?.winPct ?? 0}
            tiePct={solved?.tiePct ?? 0}
            lossPct={solved?.lossPct ?? 100}
          />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1 font-mono text-[10px] text-slate-400">
          <span className="text-emerald-300">win {solved ? pct(solved.winPct, 2) : '—'}</span>
          <span className="text-amber-300">tie {solved ? pct(solved.tiePct, 2) : '—'}</span>
          <span className="text-rose-300">loss {solved ? pct(solved.lossPct, 2) : '—'}</span>
        </div>
      </section>

      <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">pot odds &amp; EV</h2>
        <dl className="mt-3 space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between gap-2 text-slate-500">
            <dt>pot</dt>
            <dd className="tabular-nums text-slate-200">{money(potOdds?.potSize ?? potOf(state))}</dd>
          </div>
          <div className="flex justify-between gap-2 text-slate-500">
            <dt>to call</dt>
            <dd className="tabular-nums text-slate-200">{money(potOdds?.betToCall ?? toCall)}</dd>
          </div>
          <div className="flex justify-between gap-2 text-slate-500">
            <dt>required equity</dt>
            <dd className="tabular-nums text-slate-200">
              {potOdds ? pct(potOdds.requiredEquityPct) : '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-2 text-slate-500">
            <dt>equity edge</dt>
            <dd
              className={`tabular-nums ${
                (potOdds?.equityEdgePct ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {potOdds ? `${potOdds.equityEdgePct >= 0 ? '+' : ''}${potOdds.equityEdgePct.toFixed(2)} pts` : '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-2 border-t border-white/5 pt-1.5 text-slate-500">
            <dt>EV of calling</dt>
            <dd className={`tabular-nums ${(potOdds?.evCall ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {potOdds ? `${potOdds.evCall >= 0 ? '+' : ''}${potOdds.evCall.toFixed(1)} chips` : '—'}
            </dd>
          </div>
        </dl>
        <p
          className={`mt-3 rounded-md border px-2 py-1 text-center font-mono text-[10px] uppercase tracking-[0.14em] ${
            potOdds?.profitable
              ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-200'
              : 'border-rose-300/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {potOdds ? (potOdds.profitable ? `${potOdds.oddsRatio} — call is +EV` : `${potOdds.oddsRatio} — fold is better`) : 'waiting for a price'}
        </p>
      </section>

      <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">outs</h2>
          <span className="font-mono text-sm tabular-nums text-emerald-200">
            {solved?.outs.available ? solved.outs.total : '—'}
          </span>
        </div>
        {solved?.outs.available ? (
          <div className="mt-2 space-y-1.5">
            {solved.outs.groups.map((group) => (
              <div key={group.category} className="font-mono text-[10px]">
                <div className="flex justify-between gap-2 text-slate-400">
                  <span>{group.name}</span>
                  <span className="text-slate-500">{group.cards.length} cards</span>
                </div>
                <p className="truncate text-[9px] text-slate-600">{group.cards.map(cardLabel).join(' ')}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
            {solved?.outs.reason ?? 'Deal a flop to count outs.'}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-1">
          {liveOpponents.map((seat) => (
            <span
              key={seat.id}
              className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[9px] text-slate-400"
            >
              {seat.name} {money(seat.stack)}
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4 lg:col-span-2">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
            final hand distribution
          </h2>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">hero vs average opponent</span>
        </div>
        {chartData.length > 0 ? (
          <div className="mt-2 h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 12, bottom: 0, left: 4 }}
                barGap={2}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis
                  type="number"
                  unit="%"
                  tick={{ fill: '#64748b', fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={76}
                  tick={{ fill: '#94a3b8', fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    background: '#071813',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                  labelStyle={{ color: '#e2e8f0' }}
                />
                <Bar dataKey="hero" name="Hero" fill="#34d399" radius={[0, 3, 3, 0]} barSize={6} />
                <Bar dataKey="opponent" name="Opponent" fill="#475569" radius={[0, 3, 3, 0]} barSize={6} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-6 text-center font-mono text-[10px] text-slate-600">waiting for the first simulation…</p>
        )}
      </section>

      <section className="rounded-2xl border border-white/5 bg-felt-900/70 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">session</h2>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
            {Math.round(ideality * 100)}% · {playStyleLabel(ideality)}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-white/5 bg-black/25 px-2 py-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">hands</span>
            <div className="font-mono text-sm tabular-nums text-slate-100">{stats.hands}</div>
          </div>
          <div className="rounded-lg border border-white/5 bg-black/25 px-2 py-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">net</span>
            <div className={`font-mono text-sm tabular-nums ${stats.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {stats.net >= 0 ? '+' : ''}
              {money(stats.net)}
            </div>
          </div>
          <div className="rounded-lg border border-white/5 bg-black/25 px-2 py-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">showdowns won</span>
            <div className="font-mono text-sm tabular-nums text-slate-100">
              {stats.wins}/{stats.showdowns}
            </div>
          </div>
          <div className="rounded-lg border border-white/5 bg-black/25 px-2 py-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">biggest pot</span>
            <div className="font-mono text-sm tabular-nums text-slate-100">{money(stats.biggestPot)}</div>
          </div>
        </div>
        <div className="mt-3 space-y-1 border-t border-white/5 pt-2">
          <div className="flex justify-between font-mono text-[10px] text-slate-500">
            <span>simulation samples</span>
            <span className="tabular-nums text-slate-400">{(solved?.simulations ?? 0).toLocaleString('en-US')}</span>
          </div>
        </div>
      </section>
    </div>
  )
}
