'use client'

import { useState } from 'react'
import { FastForward, Play, RotateCcw } from 'lucide-react'
import { legalActions, potOf, sessionStats, type Action, type LegalActions, type TableState } from '@/lib/gameEngine'

const money = (value: number): string => value.toLocaleString('en-US')

function defaultAmount(state: TableState, legal: LegalActions, pot: number): number {
  const raise = Math.max(state.minRaise, Math.round(((pot + legal.toCall) * 0.6) / state.bigBlind) * state.bigBlind)
  return Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, state.currentBet + raise))
}

interface ActionBarProps {
  state: TableState
  onAction: (action: Action) => void
  onNextHand: () => void
  onNewGame: () => void
  onFastForward: () => void
}

export function ActionBar({ state, onAction, onNextHand, onNewGame, onFastForward }: ActionBarProps) {
  const hero = state.seats[0]
  const legal = legalActions(state, 0)
  const pot = potOf(state)
  const stats = sessionStats(state)
  const heroTurn = state.phase === 'betting' && state.toAct === 0
  const [amount, setAmount] = useState(() => defaultAmount(state, legal, pot))

  const canFastForward = hero.folded || hero.allIn || hero.stack === 0
  const outOfChips = hero.stack <= 0 || state.seats.filter((seat) => seat.stack > 0).length < 2

  const sizeTo = (fraction: number): number => {
    const target = state.currentBet + (pot + legal.toCall) * fraction
    const rounded = Math.round(target / state.bigBlind) * state.bigBlind
    return Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, rounded))
  }

  if (state.phase === 'complete') {
    return (
      <div className="rounded-2xl border border-amber-300/20 bg-felt-900/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-amber-200/70">hand complete</p>
            <p className="mt-1 text-sm text-emerald-50">{state.result?.summary ?? 'Hand over.'}</p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-500">
              session {stats.net >= 0 ? '+' : ''}
              {money(stats.net)} over {stats.hands} {stats.hands === 1 ? 'hand' : 'hands'} · stack{' '}
              {money(hero.stack)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onNewGame}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" /> New game
            </button>
            {outOfChips ? (
              <button
                type="button"
                onClick={onNewGame}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/40 bg-emerald-400/15 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-100 transition hover:bg-emerald-400/25"
              >
                <Play className="h-3 w-3" /> Buy back in
              </button>
            ) : (
              <button
                type="button"
                onClick={onNextHand}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/40 bg-emerald-400/15 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-100 transition hover:bg-emerald-400/25"
              >
                <Play className="h-3 w-3" /> Deal next hand
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (!heroTurn) {
    const actor = state.toAct === null ? null : state.seats[state.toAct]
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-felt-900/70 px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          {actor ? `${actor.name} is thinking…` : 'Dealing…'}
          <span className="font-mono text-[10px] text-slate-600">
            pot {money(pot)} · your stack {money(hero.stack)}
          </span>
        </div>
        {canFastForward && (
          <button
            type="button"
            onClick={onFastForward}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-300 transition hover:border-emerald-300/40 hover:text-emerald-100"
          >
            <FastForward className="h-3 w-3" /> Fast-forward
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-emerald-300/20 bg-felt-900/85 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-200/80">your turn</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-500">
          <span>
            pot <span className="text-amber-200">{money(pot)}</span>
          </span>
          <span>
            to call <span className="text-slate-200">{money(legal.toCall)}</span>
          </span>
          <span>
            stack <span className="text-emerald-200">{money(hero.stack)}</span>
          </span>
        </div>
      </div>

      {legal.canRaise && (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              step={state.bigBlind}
              value={amount}
              onChange={(event) => setAmount(Number(event.target.value))}
              aria-label="Bet size"
              className="h-1 flex-1 cursor-pointer accent-emerald-400"
            />
            <span className="w-16 text-right font-mono text-xs tabular-nums text-emerald-200">
              {money(amount)}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: '½ pot', fraction: 0.5 },
              { label: '¾ pot', fraction: 0.75 },
              { label: 'pot', fraction: 1 },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => setAmount(sizeTo(option.fraction))}
                className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-400 transition hover:border-emerald-300/40 hover:text-emerald-100"
              >
                {option.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAmount(legal.maxRaiseTo)}
              className="rounded-md border border-rose-300/20 bg-rose-500/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-rose-200 transition hover:border-rose-300/50"
            >
              all-in
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onAction({ type: 'fold' })}
          className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-rose-200 transition hover:bg-rose-500/20"
        >
          Fold
        </button>
        <button
          type="button"
          onClick={() => onAction({ type: legal.toCall > 0 ? 'call' : 'check' })}
          className="rounded-lg border border-white/15 bg-white/[0.05] px-2 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-100 transition hover:bg-white/[0.1]"
        >
          {legal.toCall > 0 ? `Call ${money(legal.toCall)}` : 'Check'}
        </button>
        <button
          type="button"
          disabled={!legal.canRaise}
          onClick={() =>
            onAction({ type: state.currentBet === 0 ? 'bet' : 'raise', to: Math.min(amount, legal.maxRaiseTo) })
          }
          className="rounded-lg border border-emerald-300/40 bg-emerald-400/15 px-2 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-100 transition hover:bg-emerald-400/25 disabled:cursor-not-allowed disabled:opacity-30"
        >
          {state.currentBet === 0 ? 'Bet' : 'Raise'} {money(Math.min(amount, legal.maxRaiseTo))}
        </button>
      </div>
    </div>
  )
}
