'use client'

import { potOf, type Seat, type TableState } from '@/lib/gameEngine'
import { PlayingCard } from './PlayingCard'

const STREET_LABEL: Record<TableState['street'], string> = {
  preflop: 'pre-flop',
  flop: 'flop',
  turn: 'turn',
  river: 'river',
}

const money = (value: number): string => value.toLocaleString('en-US')

function seatPosition(index: number, total: number): { left: number; top: number } {
  const angle = Math.PI / 2 + (index * 2 * Math.PI) / total
  return { left: 50 + 40 * Math.cos(angle), top: 50 + 36 * Math.sin(angle) }
}

function SeatView({
  seat,
  state,
  fourColor,
  isWinner,
}: {
  seat: Seat
  state: TableState
  fourColor: boolean
  isWinner: boolean
}) {
  const isActor = state.phase === 'betting' && state.toAct === seat.id
  const showdown = state.result?.showdown.find((hand) => hand.seat === seat.id)
  const faceDown = !seat.isHero && !seat.revealed
  const position = seatPosition(seat.id, state.seats.length)

  const status = seat.folded
    ? 'folded'
    : showdown
      ? showdown.handName
      : seat.allIn
        ? 'all-in'
        : (seat.lastAction ?? (isActor ? (seat.isHero ? 'your turn' : 'thinking…') : ''))

  return (
    <div
      className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${position.left}%`, top: `${position.top}%` }}
    >
      <div className={`flex flex-col items-center gap-1 ${seat.folded ? 'opacity-40' : ''}`}>
        <div className="relative flex gap-[2px]">
          {seat.hole.length === 2 ? (
            seat.hole.map((card, index) => (
              <PlayingCard
                key={`${seat.id}-${index}-${faceDown ? 'back' : card}`}
                card={card}
                size={seat.isHero ? 'sm' : 'xs'}
                fourColor={fourColor}
                faceDown={faceDown}
              />
            ))
          ) : (
            <span className="block h-[40px] w-[60px] rounded-[3px] border border-dashed border-white/10" />
          )}

          {state.dealer === seat.id && (
            <span className="absolute -right-2 -top-2 grid h-4 w-4 place-items-center rounded-full border border-amber-200/70 bg-amber-100 font-mono text-[8px] font-bold text-amber-900 shadow-md shadow-black/50">
              D
            </span>
          )}
        </div>

        <div
          className={`w-[76px] rounded-md border px-1 py-1 text-center backdrop-blur sm:w-[92px] ${
            isWinner
              ? 'border-amber-300/70 bg-amber-300/15 shadow-[0_0_20px_-4px_rgba(251,191,36,0.6)]'
              : isActor
                ? 'border-emerald-300/70 bg-emerald-400/15 shadow-[0_0_18px_-4px_rgba(52,211,153,0.65)]'
                : 'border-white/10 bg-black/55'
          }`}
        >
          <div className="flex items-center justify-center gap-1">
            <span className="truncate text-[9px] font-medium text-slate-200 sm:text-[10px]">{seat.name}</span>
            {seat.allIn && !seat.folded && (
              <span className="rounded-sm bg-rose-500/20 px-1 font-mono text-[7px] uppercase tracking-wide text-rose-200">
                all-in
              </span>
            )}
          </div>
          <div className="font-mono text-[9px] tabular-nums text-emerald-200/90 sm:text-[10px]">
            {money(seat.stack)}
          </div>
          <div className="h-3 truncate font-mono text-[7px] uppercase tracking-[0.08em] text-slate-400 sm:text-[8px]">
            {status}
          </div>
        </div>

        {seat.bet > 0 && (
          <span className="flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-400/10 px-1.5 py-[1px] font-mono text-[8px] tabular-nums text-amber-200">
            <span className="h-1 w-1 rounded-full bg-amber-300" />
            {money(seat.bet)}
          </span>
        )}
      </div>
    </div>
  )
}

export function PokerTable({ state, fourColor }: { state: TableState; fourColor: boolean }) {
  const pot = potOf(state)
  const winners = new Set(state.result?.winners.map((winner) => winner.seat) ?? [])

  return (
    <section className="relative mx-auto w-full max-w-3xl px-2 pb-4 pt-6 sm:px-6">
      <div className="relative aspect-[16/11] w-full">
        {/* Rail */}
        <div className="absolute inset-0 rounded-[50%] border border-amber-950/70 bg-[linear-gradient(180deg,#2c1d13,#150d08)] shadow-[0_35px_70px_-35px_rgba(0,0,0,0.95),inset_0_2px_0_rgba(255,255,255,0.05)]" />
        {/* Felt */}
        <div className="absolute inset-[3.2%] overflow-hidden rounded-[50%] border border-black/50 bg-[radial-gradient(ellipse_at_50%_0%,#1a5140,#0c3025_58%,#07211a)] shadow-[inset_0_0_50px_rgba(0,0,0,0.65)]">
          <div className="absolute inset-[8%] rounded-[50%] border border-emerald-200/10" />
          <div className="absolute inset-[15%] rounded-[50%] border border-emerald-200/5" />
          <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.015)_0_1px,transparent_1px_3px)]" />
          {/* Table logo */}
          <div className="absolute left-1/2 top-[22%] -translate-x-1/2 whitespace-nowrap font-mono text-[7px] uppercase tracking-[0.42em] text-emerald-200/20 sm:text-[9px]">
            pokingstick
          </div>
        </div>

        {/* Pot and board */}
        <div className="absolute left-1/2 top-1/2 flex w-[90%] max-w-[350px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-amber-300/20 bg-black/50 px-3 py-1 backdrop-blur-sm">
            <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-slate-400">pot</span>
            <span className="font-mono text-sm tabular-nums text-amber-200">{money(pot)}</span>
          </div>

          <div className="flex justify-center gap-1 sm:gap-1.5">
            {Array.from({ length: 5 }, (_, index) => {
              const card = state.board.at(index)
              return card === undefined ? (
                <span
                  key={`slot-${index}`}
                  className="block h-[72px] w-[51px] rounded-[6px] border border-dashed border-emerald-200/10 sm:h-[86px] sm:w-[61px]"
                />
              ) : (
                <PlayingCard key={`board-${index}-${card}`} card={card} size="md" fourColor={fourColor} />
              )
            })}
          </div>

          <div className="flex max-w-full flex-col items-center gap-0.5 text-center">
            <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-slate-500">
              {state.phase === 'complete' ? 'showdown' : STREET_LABEL[state.street]}
            </span>
            {state.phase === 'complete' && state.result && (
              <span className="rounded-md border border-emerald-300/20 bg-black/40 px-2 py-0.5 text-[10px] text-emerald-100/90">
                {state.result.summary}
              </span>
            )}
          </div>
        </div>

        {state.seats.map((seat) => (
          <SeatView
            key={seat.id}
            seat={seat}
            state={state}
            fourColor={fourColor}
            isWinner={winners.has(seat.id)}
          />
        ))}
      </div>
    </section>
  )
}
