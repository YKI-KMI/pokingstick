'use client'

import { useEffect, useState } from 'react'
import { requestSimulation } from '@/lib/pokerClient'
import {
  cardLabel,
  evaluateHand,
  handName,
  parseCards,
  type SimulateOptions,
  type SimulationResult,
} from '@/lib/pokerEngine'

/*
 * Stage 1 verification page — a temporary harness that pushes sample hands
 * through the Web Worker and prints the engine's output. Stage 2 replaces it
 * with the live table UI.
 */

interface Scenario {
  id: string
  title: string
  note: string
  options: SimulateOptions
}

const SCENARIOS: Scenario[] = [
  {
    id: 'preflop-pair',
    title: 'AA vs KK — heads-up, pre-flop',
    note: 'Monte Carlo, 15,000 iterations. Aces should sit near 82% equity.',
    options: {
      hero: parseCards('Ah Ad'),
      opponents: 1,
      villainHands: [parseCards('Ks Kd')],
      iterations: 15000,
      potSize: 120,
      betToCall: 40,
    },
  },
  {
    id: 'preflop-multiway',
    title: 'AKs vs four random hands — pre-flop',
    note: 'Monte Carlo, 15,000 iterations, five players. Equity should land near 35%.',
    options: {
      hero: parseCards('Ah Kh'),
      opponents: 4,
      iterations: 15000,
      potSize: 60,
      betToCall: 20,
    },
  },
  {
    id: 'turn-draw',
    title: 'Nut flush draw plus two overcards — turn',
    note: 'Turn: every river is enumerated. 9 hearts complete a flush and 16 cards pair the board or hero — 25 outs.',
    options: {
      hero: parseCards('Ah Kh'),
      board: parseCards('Qh 7h 2c 9d'),
      opponents: 1,
      iterations: 15000,
      potSize: 220,
      betToCall: 80,
    },
  },
  {
    id: 'river-exact',
    title: 'Royal flush — river, fully exact',
    note: 'Every hole card is known, so a single exhaustive pass gives a 100% win.',
    options: {
      hero: parseCards('As Ks'),
      board: parseCards('Qs Js Ts 2h 4d'),
      opponents: 1,
      villainHands: [parseCards('9s 8s')],
      potSize: 300,
      betToCall: 100,
    },
  },
]

const EVALUATOR_CHECKS: Array<{ label: string; pass: boolean }> = [
  {
    label: 'Ace-high straight flush is reported as a royal flush',
    pass: handName(evaluateHand(parseCards('Ah Kh Qh Jh Th 2c 3d'))) === 'Royal Flush',
  },
  {
    label: 'A-2-3-4-5 counts as a straight',
    pass: handName(evaluateHand(parseCards('Ah 2c 3d 4s 5h Kd 9c'))) === 'Straight',
  },
  {
    label: 'Straight flush outranks four of a kind',
    pass:
      evaluateHand(parseCards('9s 8s 7s 6s 5s 2c 2d')) >
      evaluateHand(parseCards('2h 2s 2d 2c 9s 8s 7s')),
  },
  {
    label: 'Four of a kind outranks a full house',
    pass:
      evaluateHand(parseCards('7h 7s 7d 7c Ks 2d 3c')) >
      evaluateHand(parseCards('Kh Ks Kd Qc Qs 2d 3c')),
  },
  {
    label: 'Kickers break high-card ties (AKQJ9 beats AKQJ8)',
    pass:
      evaluateHand(parseCards('Ah Ks Qd Jc 9s 3d 2c')) >
      evaluateHand(parseCards('As Kh Qc Jd 8s 4d 2h')),
  },
  {
    label: 'Kickers break two-pair ties (AAKKQ beats AAKKJ)',
    pass:
      evaluateHand(parseCards('Ah As Kd Kc Qs 3d 2c')) >
      evaluateHand(parseCards('Ad Ac Kh Ks Js 4d 2h')),
  },
  {
    label: 'Pair kickers are ordered (AAKQJ beats AAKQT)',
    pass:
      evaluateHand(parseCards('Ah As Kd Qc Js 3d 2c')) >
      evaluateHand(parseCards('Ad Ac Kh Qs Ts 4d 2h')),
  },
]

type ScenarioState = SimulationResult | { error: string }

function isErrorState(state: ScenarioState): state is { error: string } {
  return 'error' in state
}

const pct = (value: number): string => `${value.toFixed(2)}%`

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-lg border border-white/5 bg-black/25 px-3 py-2">
      <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">{label}</div>
      <div className={`mt-1 font-mono text-lg tabular-nums ${tone}`}>{value}</div>
    </div>
  )
}

function ScenarioPanel({ scenario, state }: { scenario: Scenario; state: ScenarioState | undefined }) {
  return (
    <section className="rounded-xl border border-white/10 bg-felt-900/70 p-5 shadow-lg shadow-black/30">
      <h2 className="text-sm font-semibold tracking-tight text-emerald-100">{scenario.title}</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">{scenario.note}</p>
      <p className="mt-2 font-mono text-xs text-emerald-300/80">
        hero {scenario.options.hero.map((card) => cardLabel(card)).join(' ')}
        {scenario.options.board?.length ? ` · board ${scenario.options.board.map(cardLabel).join(' ')}` : ''}
        {scenario.options.villainHands?.length ? ` · villain ${scenario.options.villainHands[0]?.map(cardLabel).join(' ')}` : ''}
      </p>

      {!state ? (
        <p className="mt-4 text-xs text-slate-500">calculating…</p>
      ) : isErrorState(state) ? (
        <p className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {state.error}
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric label="Win" value={pct(state.winPct)} tone="text-emerald-300" />
            <Metric label="Tie" value={pct(state.tiePct)} tone="text-amber-300" />
            <Metric label="Loss" value={pct(state.lossPct)} tone="text-rose-300" />
            <Metric label="Equity" value={pct(state.equityPct)} tone="text-sky-300" />
          </div>

          <p className="font-mono text-[11px] leading-relaxed text-slate-500">
            {state.mode === 'exhaustive' ? 'exact enumeration' : 'monte carlo'} ·{' '}
            {state.simulations.toLocaleString('en-US')} simulations ·{' '}
            {state.boardExhaustive
              ? `${state.boardCompletions} board runout(s) × ${state.samplesPerCompletion} sample(s)`
              : `${state.iterationsRequested.toLocaleString('en-US')} iterations`}{' '}
            · {state.elapsedMs.toFixed(0)} ms · seed {state.seed}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">Outs</h3>
              {state.outs.available ? (
                <div className="mt-1 space-y-1">
                  <p className="font-mono text-sm tabular-nums text-emerald-200">{state.outs.total} outs</p>
                  {state.outs.groups.map((group) => (
                    <p key={group.category} className="font-mono text-[11px] text-slate-400">
                      <span className="text-slate-500">{group.name}:</span> {group.cards.map(cardLabel).join(' ')}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">{state.outs.reason}</p>
              )}
            </div>

            <div>
              <h3 className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">
                Pot odds &amp; EV
              </h3>
              <p className="mt-1 font-mono text-[11px] leading-relaxed text-slate-400">
                required {pct(state.potOdds.requiredEquityPct)} · edge{' '}
                {state.potOdds.equityEdgePct >= 0 ? '+' : ''}
                {state.potOdds.equityEdgePct.toFixed(2)} pts · {state.potOdds.oddsRatio}
                <br />
                EV(call) = {state.potOdds.evCall >= 0 ? '+' : ''}
                {state.potOdds.evCall.toFixed(2)} chips →{' '}
                <span className={state.potOdds.profitable ? 'text-emerald-300' : 'text-rose-300'}>
                  {state.potOdds.profitable ? 'call' : 'fold'}
                </span>
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">
              Final hand distribution — hero vs. average opponent
            </h3>
            <div className="mt-1 overflow-hidden rounded-lg border border-white/5">
              <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
                <thead>
                  <tr className="bg-black/30 text-left text-slate-500">
                    <th className="px-2 py-1 font-medium">hand</th>
                    <th className="px-2 py-1 text-right font-medium">hero</th>
                    <th className="px-2 py-1 text-right font-medium">opponent</th>
                  </tr>
                </thead>
                <tbody>
                  {[...state.handCategories].reverse().map((row) => (
                    <tr key={row.category} className="border-t border-white/5 text-slate-400">
                      <td className="px-2 py-1">{row.name}</td>
                      <td className="px-2 py-1 text-right text-emerald-200/90">{row.heroPct.toFixed(3)}%</td>
                      <td className="px-2 py-1 text-right text-slate-500">{row.opponentPct.toFixed(3)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default function Stage1VerificationPage() {
  const [runId, setRunId] = useState(0)
  const [results, setResults] = useState<Record<string, ScenarioState>>({})
  const [isRunning, setIsRunning] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function runAll() {
      for (const scenario of SCENARIOS) {
        try {
          const result = await requestSimulation(scenario.options)
          if (cancelled) return
          setResults((previous) => ({ ...previous, [scenario.id]: result }))
        } catch (error) {
          if (cancelled) return
          const message = error instanceof Error ? error.message : String(error)
          setResults((previous) => ({ ...previous, [scenario.id]: { error: message } }))
        }
      }
      if (!cancelled) setIsRunning(false)
    }

    void runAll()
    return () => {
      cancelled = true
    }
  }, [runId])

  const passed = EVALUATOR_CHECKS.filter((check) => check.pass).length

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <header className="border-b border-white/10 pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-emerald-400/70">
          stage 1 · engine verification
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-emerald-50">pokingstick</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
          Texas Hold’em probability engine running inside a dedicated Web Worker. This temporary page exists
          only to prove the math; Stage 2 replaces it with the live table.
        </p>
        <button
          type="button"
          onClick={() => {
            setResults({})
            setIsRunning(true)
            setRunId((value) => value + 1)
          }}
          className="mt-4 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-400/20"
        >
          {isRunning ? 're-run all' : 'run again'}
        </button>
      </header>

      <section className="mt-5 rounded-xl border border-white/10 bg-felt-900/70 p-4">
        <h2 className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">
          Evaluator checks
        </h2>
        <p className="mt-1 font-mono text-sm tabular-nums text-emerald-200">
          {passed} / {EVALUATOR_CHECKS.length} passed
        </p>
        <ul className="mt-2 space-y-1">
          {EVALUATOR_CHECKS.map((check) => (
            <li key={check.label} className="font-mono text-[11px] text-slate-400">
              <span className={check.pass ? 'text-emerald-400' : 'text-rose-400'}>{check.pass ? '✓' : '✗'}</span>{' '}
              {check.label}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-5 space-y-4">
        {SCENARIOS.map((scenario) => (
          <ScenarioPanel key={scenario.id} scenario={scenario} state={results[scenario.id]} />
        ))}
      </div>
    </main>
  )
}
