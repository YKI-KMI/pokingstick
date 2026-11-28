/**
 * pokingstick — no-limit Texas Hold'em table simulator.
 *
 * Pure, immutable rules engine: every function returns a new TableState so a
 * React view can render the table directly from it. Opponents decide with the
 * same Monte Carlo equity engine as the analysis panel, thinned out according
 * to an `ideality` setting (0 = reckless, 1 = disciplined).
 */

import { DECK_SIZE, cardLabel, evaluateHand, handName, simulate, type Card } from './pokerEngine'

export const STARTING_STACK = 1000
export const SMALL_BLIND = 10
export const BIG_BLIND = 20
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 9

export type Street = 'preflop' | 'flop' | 'turn' | 'river'
export type Phase = 'betting' | 'complete'
export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise'

export interface Action {
  type: ActionType
  /** Total chips committed on this street after a bet or raise. */
  to?: number
}

export interface Seat {
  id: number
  name: string
  isHero: boolean
  stack: number
  hole: Card[]
  folded: boolean
  allIn: boolean
  /** Chips committed on the current street. */
  bet: number
  /** Chips committed across the whole hand. */
  committed: number
  /** Has acted since the last aggression on this street. */
  acted: boolean
  lastAction: string | null
  sittingOut: boolean
  revealed: boolean
}

export interface LogEntry {
  id: number
  handNo: number
  street: Street | 'showdown'
  text: string
}

export interface HandWinner {
  seat: number
  name: string
  amount: number
  handName: string | null
}

export interface ShowdownHand {
  seat: number
  name: string
  hole: Card[]
  handName: string
  isWinner: boolean
}

export interface HandResult {
  winners: HandWinner[]
  showdown: ShowdownHand[]
  pot: number
  summary: string
}

export interface HandSummary {
  handNo: number
  pot: number
  heroDelta: number
  heroWon: boolean
  wentToShowdown: boolean
  heroHand: string | null
}

export interface TableState {
  handNo: number
  seats: Seat[]
  board: Card[]
  deck: Card[]
  street: Street
  currentBet: number
  minRaise: number
  toAct: number | null
  dealer: number
  smallBlind: number
  bigBlind: number
  phase: Phase
  result: HandResult | null
  log: LogEntry[]
  history: HandSummary[]
  startingStack: number
  nextLogId: number
}

export interface TableConfig {
  players: number
  startingStack?: number
  smallBlind?: number
  bigBlind?: number
}

export interface LegalActions {
  toCall: number
  canCheck: boolean
  canCall: boolean
  canRaise: boolean
  minRaiseTo: number
  maxRaiseTo: number
  isBet: boolean
}

export interface SessionStats {
  hands: number
  net: number
  wins: number
  showdowns: number
  biggestPot: number
}

const SEAT_NAMES = ['You', 'Mira', 'Dex', 'Ilsa', 'Kenji', 'Nadia', 'Rook', 'Sable', 'Taj'] as const
const LOG_LIMIT = 140

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items]
  for (let index = out.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    const item = out[index]
    out[index] = out[swap]
    out[swap] = item
  }
  return out
}

/** Total chips in the middle, including the current street's live bets. */
export function potOf(state: TableState): number {
  return state.seats.reduce((total, seat) => total + seat.committed, 0)
}

/** Seats still contesting the pot (dealt in and not folded). */
export function liveSeats(seats: readonly Seat[]): Seat[] {
  return seats.filter((seat) => !seat.sittingOut && !seat.folded && seat.hole.length === 2)
}

/** Number of opponents still in the hand, at least one, at most eight. */
export function liveOpponentCount(state: TableState): number {
  const live = liveSeats(state.seats).filter((seat) => !seat.isHero).length
  return clamp(live, 1, 8)
}

/** Entrants in clockwise order after `from`, excluding absent seats. */
function rotation(seats: readonly Seat[], from: number): Seat[] {
  const order: Seat[] = []
  for (let step = 1; step <= seats.length; step++) {
    const seat = seats[(from + step) % seats.length]
    if (!seat.sittingOut) order.push(seat)
  }
  return order
}

function nextSeatWithChips(seats: readonly Seat[], from: number): number {
  for (let step = 1; step <= seats.length; step++) {
    const seat = seats[(from + step) % seats.length]
    if (seat.stack > 0) return seat.id
  }
  return from
}

function nextActor(seats: readonly Seat[], from: number, currentBet: number): number | null {
  for (let step = 1; step <= seats.length; step++) {
    const seat = seats[(from + step) % seats.length]
    if (seat.sittingOut || seat.folded || seat.allIn || seat.hole.length !== 2) continue
    if (!seat.acted || seat.bet !== currentBet) return seat.id
  }
  return null
}

/* -------------------------------------------------------------------------- */
/* Starting a session and a hand                                                */
/* -------------------------------------------------------------------------- */

export function createTable(config: TableConfig): TableState {
  const players = clamp(Math.trunc(config.players), MIN_PLAYERS, MAX_PLAYERS)
  const startingStack = config.startingStack ?? STARTING_STACK
  const smallBlind = config.smallBlind ?? SMALL_BLIND
  const bigBlind = config.bigBlind ?? BIG_BLIND

  const seats: Seat[] = Array.from({ length: players }, (_, index) => ({
    id: index,
    name: SEAT_NAMES[index] ?? `Seat ${index + 1}`,
    isHero: index === 0,
    stack: startingStack,
    hole: [],
    folded: false,
    allIn: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null,
    sittingOut: false,
    revealed: false,
  }))

  const base: TableState = {
    handNo: 0,
    seats,
    board: [],
    deck: [],
    street: 'preflop',
    currentBet: 0,
    minRaise: bigBlind,
    toAct: null,
    dealer: Math.floor(Math.random() * players),
    smallBlind,
    bigBlind,
    phase: 'betting',
    result: null,
    log: [],
    history: [],
    startingStack,
    nextLogId: 1,
  }

  return startHand(base)
}

/** Deals a new hand from the current stacks and rotates the button. */
export function startHand(state: TableState): TableState {
  const handNo = state.handNo + 1
  const seats = state.seats.map((seat) => ({
    ...seat,
    hole: [],
    folded: false,
    allIn: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null,
    revealed: false,
    sittingOut: seat.stack <= 0,
  }))

  const hero = seats[0]
  const contenders = seats.filter((seat) => !seat.sittingOut)

  if (hero.stack <= 0 || contenders.length < 2) {
    const summary =
      hero.stack <= 0 ? 'You are out of chips. Start a new game.' : 'Not enough players with chips left.'
    return {
      ...state,
      handNo,
      seats,
      board: [],
      deck: [],
      street: 'preflop',
      currentBet: 0,
      toAct: null,
      phase: 'complete',
      result: { winners: [], showdown: [], pot: 0, summary },
    }
  }

  const dealer = state.handNo === 0 ? state.dealer : nextSeatWithChips(seats, state.dealer)
  const shuffled = shuffle(Array.from({ length: DECK_SIZE }, (_, card) => card))
  const order = rotation(seats, dealer)
  for (const seat of order) {
    seat.hole = [shuffled.pop() as Card, shuffled.pop() as Card]
  }

  // Heads-up, the button posts the small blind; otherwise the blinds follow the button.
  const smallBlindSeat = order.length === 2 ? order[1] : order[0]
  const bigBlindSeat = order.length === 2 ? order[0] : order[1]

  const post = (seat: Seat, amount: number) => {
    const paid = Math.min(amount, seat.stack)
    seat.stack -= paid
    seat.bet += paid
    seat.committed += paid
    if (seat.stack === 0) seat.allIn = true
  }
  post(smallBlindSeat, state.smallBlind)
  post(bigBlindSeat, state.bigBlind)

  const currentBet = Math.max(...order.map((seat) => seat.bet))
  const log: LogEntry[] = [
    ...state.log,
    {
      id: state.nextLogId,
      handNo,
      street: 'preflop' as const,
      text: `Hand #${handNo} — ${smallBlindSeat.name} posts ${smallBlindSeat.bet}, ${bigBlindSeat.name} posts ${bigBlindSeat.bet}`,
    },
  ].slice(-LOG_LIMIT)

  const next: TableState = {
    ...state,
    handNo,
    seats,
    board: [],
    deck: shuffled,
    street: 'preflop',
    currentBet,
    minRaise: state.bigBlind,
    toAct: null,
    dealer,
    phase: 'betting',
    result: null,
    log,
    nextLogId: state.nextLogId + 1,
  }

  const actors = liveSeats(seats).filter((seat) => !seat.allIn)
  if (actors.length <= 1) return runOutAndShowdown(next)

  return { ...next, toAct: nextActor(seats, bigBlindSeat.id, currentBet) }
}

/* -------------------------------------------------------------------------- */
/* Legal actions and applying them                                             */
/* -------------------------------------------------------------------------- */

export function legalActions(state: TableState, seatIndex: number): LegalActions {
  const seat = state.seats[seatIndex]
  const toCall = Math.max(0, state.currentBet - seat.bet)
  const maxRaiseTo = seat.bet + seat.stack
  const openingSize = state.currentBet === 0 ? state.bigBlind : state.minRaise
  const minRaiseTo = Math.min(maxRaiseTo, state.currentBet + openingSize)
  const canRaise = !seat.folded && !seat.allIn && maxRaiseTo > state.currentBet && seat.stack > toCall

  return {
    toCall,
    canCheck: toCall === 0,
    canCall: toCall > 0 && seat.stack > 0,
    canRaise,
    minRaiseTo,
    maxRaiseTo,
    isBet: state.currentBet === 0,
  }
}

export function applyAction(state: TableState, seatIndex: number, action: Action): TableState {
  if (state.phase !== 'betting' || state.toAct !== seatIndex) return state
  const source = state.seats[seatIndex]
  if (!source || source.folded || source.allIn || source.sittingOut) return state

  const legal = legalActions(state, seatIndex)
  const seats = state.seats.map((seat) => ({ ...seat }))
  const actor = seats[seatIndex]
  let currentBet = state.currentBet
  let minRaise = state.minRaise
  let log = state.log

  const addLog = (text: string) => {
    log = [...log, { id: state.nextLogId, handNo: state.handNo, street: state.street, text }].slice(-LOG_LIMIT)
  }

  if (action.type === 'fold') {
    actor.folded = true
    actor.lastAction = 'folded'
    addLog(`${actor.name} folds`)
  } else if (action.type === 'check') {
    if (legal.toCall > 0) return state
    actor.acted = true
    actor.lastAction = 'checked'
    addLog(`${actor.name} checks`)
  } else if (action.type === 'call') {
    const paid = Math.min(legal.toCall, actor.stack)
    actor.stack -= paid
    actor.bet += paid
    actor.committed += paid
    if (actor.stack === 0) actor.allIn = true
    actor.acted = true
    actor.lastAction = paid === 0 ? 'checked' : `called ${paid}`
    addLog(paid === 0 ? `${actor.name} checks` : `${actor.name} calls ${paid}${actor.allIn ? ' (all-in)' : ''}`)
  } else {
    const requested = action.to ?? legal.minRaiseTo
    const target = clamp(requested, legal.minRaiseTo, legal.maxRaiseTo)
    const paid = Math.min(target - actor.bet, actor.stack)
    if (paid <= 0) return state

    actor.stack -= paid
    actor.bet += paid
    actor.committed += paid
    if (actor.stack === 0) actor.allIn = true

    if (actor.bet > currentBet) {
      const increment = actor.bet - currentBet
      if (increment >= minRaise) minRaise = increment
      currentBet = actor.bet
      for (const seat of seats) if (seat.id !== actor.id) seat.acted = false
    }

    const opening = state.currentBet === 0
    actor.acted = true
    actor.lastAction = opening ? `bet ${actor.bet}` : `raised ${actor.bet}`
    addLog(
      `${actor.name} ${opening ? 'bets' : 'raises to'} ${actor.bet}${actor.allIn ? ' (all-in)' : ''}`,
    )
  }

  const next: TableState = {
    ...state,
    seats,
    currentBet,
    minRaise,
    toAct: null,
    log,
    nextLogId: state.nextLogId + 1,
  }

  return afterAction(next, seatIndex)
}

function afterAction(state: TableState, actedSeat: number): TableState {
  const live = liveSeats(state.seats)
  if (live.length === 0) return state
  if (live.length === 1) return awardUncontested(state, live[0])

  const actors = live.filter((seat) => !seat.allIn)
  if (actors.length <= 1) return runOutAndShowdown(state)

  if (actors.every((seat) => seat.acted && seat.bet === state.currentBet)) return advanceStreet(state)

  const next = nextActor(state.seats, actedSeat, state.currentBet)
  return next === null ? advanceStreet(state) : { ...state, toAct: next }
}

function advanceStreet(state: TableState): TableState {
  if (state.street === 'river') return showdown(state)

  const nextStreet: Street = state.street === 'preflop' ? 'flop' : state.street === 'flop' ? 'turn' : 'river'
  const seats = state.seats.map((seat) => ({
    ...seat,
    bet: 0,
    acted: false,
    lastAction: seat.folded || seat.sittingOut ? seat.lastAction : null,
  }))
  const deck = [...state.deck]
  const board = [...state.board]
  const count = nextStreet === 'flop' ? 3 : 1
  for (let dealt = 0; dealt < count; dealt++) {
    const card = deck.pop()
    if (card !== undefined) board.push(card)
  }

  const label = nextStreet === 'flop' ? 'Flop' : nextStreet === 'turn' ? 'Turn' : 'River'
  const log = [
    ...state.log,
    { id: state.nextLogId, handNo: state.handNo, street: nextStreet, text: `${label}: ${board.map(cardLabel).join(' ')}` },
  ].slice(-LOG_LIMIT)

  const next: TableState = {
    ...state,
    seats,
    deck,
    board,
    street: nextStreet,
    currentBet: 0,
    minRaise: state.bigBlind,
    toAct: null,
    log,
    nextLogId: state.nextLogId + 1,
  }

  const actors = liveSeats(seats).filter((seat) => !seat.allIn)
  if (actors.length <= 1) return runOutAndShowdown(next)

  return { ...next, toAct: nextActor(seats, state.dealer, 0) }
}

/* -------------------------------------------------------------------------- */
/* Finishing a hand                                                             */
/* -------------------------------------------------------------------------- */

function completeBoard(state: TableState): TableState {
  const deck = [...state.deck]
  const board = [...state.board]
  while (board.length < 5) {
    const card = deck.pop()
    if (card === undefined) break
    board.push(card)
  }
  return { ...state, deck, board }
}

function runOutAndShowdown(state: TableState): TableState {
  return showdown(completeBoard(state))
}

function awardUncontested(state: TableState, winner: Seat): TableState {
  const totalPot = potOf(state)
  const seats = state.seats.map((seat) => ({
    ...seat,
    bet: 0,
    stack: seat.id === winner.id ? seat.stack + totalPot : seat.stack,
    revealed: false,
  }))
  const heroCommitted = state.seats[0].committed
  const heroDelta = (winner.id === 0 ? totalPot : 0) - heroCommitted
  const summary = `${winner.name} wins ${totalPot} — everyone else folded`
  const log = [
    ...state.log,
    { id: state.nextLogId, handNo: state.handNo, street: state.street, text: summary },
  ].slice(-LOG_LIMIT)
  const history: HandSummary[] = [
    ...state.history,
    {
      handNo: state.handNo,
      pot: totalPot,
      heroDelta,
      heroWon: winner.id === 0,
      wentToShowdown: false,
      heroHand: null,
    },
  ]

  return {
    ...state,
    seats,
    toAct: null,
    currentBet: 0,
    phase: 'complete',
    result: {
      winners: [{ seat: winner.id, name: winner.name, amount: totalPot, handName: null }],
      showdown: [],
      pot: totalPot,
      summary,
    },
    history,
    log,
    nextLogId: state.nextLogId + 1,
  }
}

function showdown(state: TableState): TableState {
  const filled = state.board.length === 5 ? state : completeBoard(state)
  const live = liveSeats(filled.seats)
  const liveIds = new Set(live.map((seat) => seat.id))
  const seats = filled.seats.map((seat) => ({
    ...seat,
    bet: 0,
    revealed: seat.hole.length === 2 && !seat.folded && !seat.sittingOut,
  }))

  const board = filled.board
  const scores = new Map<number, number>()
  for (const seat of live) scores.set(seat.id, evaluateHand([...seat.hole, ...board]))

  // Build main and side pots from each seat's total contribution.
  const levels = [...new Set(seats.filter((seat) => seat.committed > 0).map((seat) => seat.committed))].sort(
    (a, b) => a - b,
  )
  const payouts = new Map<number, number>()
  let previous = 0

  for (const level of levels) {
    const amount = seats.reduce(
      (total, seat) => total + Math.max(0, Math.min(seat.committed, level) - previous),
      0,
    )
    previous = level
    if (amount <= 0) continue

    const eligible = live.filter((seat) => seat.committed >= level)
    if (eligible.length === 0) continue

    const best = Math.max(...eligible.map((seat) => scores.get(seat.id) as number))
    const winners = eligible.filter((seat) => scores.get(seat.id) === best)
    let remainder = amount % winners.length
    const share = (amount - remainder) / winners.length
    for (const winner of winners) {
      const extra = remainder > 0 ? 1 : 0
      remainder -= extra
      payouts.set(winner.id, (payouts.get(winner.id) ?? 0) + share + extra)
    }
  }

  const totalPot = seats.reduce((total, seat) => total + seat.committed, 0)
  const paidSeats = seats.map((seat) => ({ ...seat, stack: seat.stack + (payouts.get(seat.id) ?? 0) }))

  const winners: HandWinner[] = [...payouts.entries()]
    .map(([seatId, amount]) => {
      const score = scores.get(seatId)
      return {
        seat: seatId,
        name: seats[seatId].name,
        amount,
        handName: score === undefined ? null : handName(score),
      }
    })
    .sort((a, b) => b.amount - a.amount)

  const showdownHands: ShowdownHand[] = live.map((seat) => {
    const score = scores.get(seat.id) as number
    return {
      seat: seat.id,
      name: seat.name,
      hole: seat.hole,
      handName: handName(score),
      isWinner: payouts.has(seat.id),
    }
  })

  const summary =
    winners.length === 0
      ? 'Pot returned.'
      : winners.length === 1
        ? `${winners[0].name} wins ${totalPot} with ${winners[0].handName}`
        : `${winners.map((winner) => winner.name).join(' & ')} split ${totalPot}`

  const heroScore = scores.get(0)
  const heroDelta = (payouts.get(0) ?? 0) - filled.seats[0].committed
  const history: HandSummary[] = [
    ...filled.history,
    {
      handNo: filled.handNo,
      pot: totalPot,
      heroDelta,
      heroWon: (payouts.get(0) ?? 0) > 0,
      wentToShowdown: liveIds.has(0),
      heroHand: heroScore === undefined ? null : handName(heroScore),
    },
  ]
  const log = [
    ...filled.log,
    { id: filled.nextLogId, handNo: filled.handNo, street: 'showdown' as const, text: summary },
  ].slice(-LOG_LIMIT)

  return {
    ...filled,
    seats: paidSeats,
    toAct: null,
    currentBet: 0,
    phase: 'complete',
    result: { winners, showdown: showdownHands, pot: totalPot, summary },
    history,
    log,
    nextLogId: filled.nextLogId + 1,
  }
}

/* -------------------------------------------------------------------------- */
/* Opponent policy                                                              */
/* -------------------------------------------------------------------------- */

/** Human-readable name for a discipline setting. */
export function playStyleLabel(ideality: number): string {
  if (ideality >= 0.85) return 'ruthless'
  if (ideality >= 0.65) return 'disciplined'
  if (ideality >= 0.45) return 'balanced'
  if (ideality >= 0.25) return 'loose'
  return 'reckless'
}

function roundToUnit(value: number, unit: number): number {
  return Math.max(unit, Math.round(value / unit) * unit)
}

function betSize(state: TableState, legal: LegalActions, pot: number, fraction: number): number {
  const raw = roundToUnit(Math.max(state.bigBlind, pot * fraction), state.bigBlind)
  return clamp(raw, legal.minRaiseTo, legal.maxRaiseTo)
}

function raiseSize(state: TableState, legal: LegalActions, pot: number, fraction: number): number {
  const raise = roundToUnit(Math.max(state.minRaise, (pot + legal.toCall) * fraction), state.bigBlind)
  return clamp(state.currentBet + raise, legal.minRaiseTo, legal.maxRaiseTo)
}

/**
 * One opponent decision. Equity comes from the same Monte Carlo engine that
 * powers the analysis tab, run with a small sample budget. `ideality` decides
 * how faithfully the seat follows pot odds; low values add noise, loose calls
 * and extra bluffs.
 */
export function decideAction(state: TableState, seatIndex: number, ideality: number): Action {
  const seat = state.seats[seatIndex]
  const legal = legalActions(state, seatIndex)
  const discipline = clamp(ideality, 0, 1)
  const opponents = liveOpponentCount(state)
  const pot = potOf(state)

  let equity = 0.45
  try {
    const sample = simulate({
      hero: seat.hole,
      board: state.board,
      opponents,
      iterations: 260,
      exhaustive: false,
    })
    equity = sample.equityPct / 100
  } catch {
    equity = 0.45
  }

  const toCall = legal.toCall
  const required = toCall > 0 ? toCall / (pot + toCall) : 0
  const noise = (1 - discipline) * 0.38
  const perceived = clamp(equity + (Math.random() - 0.5) * noise, 0.02, 0.98)
  const roll = Math.random()

  if (toCall > 0) {
    const priceIsWrong = perceived < required * 0.98
    const foldChance = 0.45 + 0.5 * discipline
    if (priceIsWrong && roll < foldChance) return { type: 'fold' }

    const edge = perceived - required
    const raiseChance = edge > 0.1 ? 0.2 + Math.min(0.55, edge) : 0.05
    if (legal.canRaise && perceived > 0.52 && roll < raiseChance) {
      const fraction = perceived > 0.72 ? 0.9 : perceived > 0.6 ? 0.65 : 0.45
      return { type: 'raise', to: raiseSize(state, legal, pot, fraction) }
    }

    return { type: 'call' }
  }

  if (legal.canRaise) {
    const valueChance = Math.max(0, perceived - 0.44) * 0.95
    const bluffChance = 0.05 + (1 - discipline) * 0.13
    if (roll < valueChance + bluffChance) {
      const fraction = perceived > 0.7 ? 0.8 : perceived > 0.56 ? 0.6 : 0.45
      return { type: 'bet', to: betSize(state, legal, pot, fraction) }
    }
  }

  return { type: 'check' }
}

/** Plays every opponent action until the hand ends or the hero must decide. */
export function playOut(state: TableState, ideality: number): TableState {
  let next = state
  for (let step = 0; step < 400 && next.phase === 'betting' && next.toAct !== null; step++) {
    const seatIndex = next.toAct
    if (next.seats[seatIndex].isHero) break
    const after = applyAction(next, seatIndex, decideAction(next, seatIndex, ideality))
    if (after === next) break
    next = after
  }
  return next
}

/* -------------------------------------------------------------------------- */
/* Session totals                                                               */
/* -------------------------------------------------------------------------- */

export function sessionStats(state: TableState): SessionStats {
  const hero = state.seats[0]
  return {
    hands: state.history.length,
    net: hero.stack - state.startingStack,
    wins: state.history.filter((hand) => hand.heroWon).length,
    showdowns: state.history.filter((hand) => hand.wentToShowdown).length,
    biggestPot: state.history.reduce((biggest, hand) => Math.max(biggest, hand.pot), 0),
  }
}

