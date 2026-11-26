/**
 * pokingstick — Texas Hold'em probability engine.
 *
 * Zero dependencies, fully synchronous and deterministic when a seed is given,
 * so it is safe to host inside a Web Worker.
 *
 * Card encoding: a card is an integer 0..51 where `rank * 4 + suit`.
 *   ranks 0..12  ->  2 3 4 5 6 7 8 9 T J Q K A
 *   suits 0..3   ->  s h d c
 */

export type Card = number

export const RANKS = '23456789TJQKA'
export const SUITS = 'shdc'
export const DECK_SIZE = 52
export const FULL_DECK: readonly Card[] = Array.from({ length: DECK_SIZE }, (_, index) => index)

/** Hand categories, weakest to strongest. Royal flush is an ace-high straight flush. */
export const HAND = {
  HIGH_CARD: 0,
  PAIR: 1,
  TWO_PAIR: 2,
  THREE_OF_A_KIND: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  FOUR_OF_A_KIND: 7,
  STRAIGHT_FLUSH: 8,
} as const

export type HandCategory = (typeof HAND)[keyof typeof HAND]

export const HAND_CATEGORY_NAMES: readonly string[] = [
  'High Card',
  'Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
]

export const DEFAULT_ITERATIONS = 15000
export const MAX_ITERATIONS = 200000

/* -------------------------------------------------------------------------- */
/* Cards                                                                      */
/* -------------------------------------------------------------------------- */

export function makeCard(rank: number, suit: number): Card {
  if (!Number.isInteger(rank) || rank < 0 || rank > 12) throw new Error(`Invalid rank: ${rank}`)
  if (!Number.isInteger(suit) || suit < 0 || suit > 3) throw new Error(`Invalid suit: ${suit}`)
  return rank * 4 + suit
}

export function cardRank(card: Card): number {
  return card >> 2
}

export function cardSuit(card: Card): number {
  return card & 3
}

export function cardLabel(card: Card): string {
  return RANKS[card >> 2] + SUITS[card & 3]
}

export function cardsLabel(cards: readonly Card[]): string {
  return cards.map(cardLabel).join(' ')
}

export function isCard(value: unknown): value is Card {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < DECK_SIZE
}

export function parseCard(label: string): Card {
  const text = label.trim()
  if (text.length !== 2) throw new Error(`Invalid card label: "${label}"`)
  const rank = RANKS.indexOf(text[0].toUpperCase())
  const suit = SUITS.indexOf(text[1].toLowerCase())
  if (rank < 0 || suit < 0) throw new Error(`Invalid card label: "${label}"`)
  return makeCard(rank, suit)
}

export function parseCards(labels: string): Card[] {
  return labels
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(parseCard)
}

/* -------------------------------------------------------------------------- */
/* 7-card evaluator                                                           */
/* -------------------------------------------------------------------------- */

/*
 * A hand score packs the category into the high bits and up to five ranked
 * nibbles into the low 20 bits, so plain numeric comparison orders hands.
 *
 *   score = (category << 20) | rank1 << 16 | rank2 << 12 | ...
 *
 * Scratch buffers are module level because evaluation is synchronous and never
 * re-enters itself; this keeps a 15k-iteration simulation allocation free.
 */
const rankCounts = new Uint8Array(13)
const suitCounts = new Uint8Array(4)
const suitMasks = new Int32Array(4)
const quadRanks = new Int8Array(2)
const tripRanks = new Int8Array(2)
const pairRanks = new Int8Array(3)

function straightHighFromMask(mask: number): number {
  for (let high = 12; high >= 4; high--) {
    const need = 0b11111 << (high - 4)
    if ((mask & need) === need) return high
  }
  // The wheel: A-2-3-4-5, which plays as a five-high straight.
  const wheel = (1 << 12) | 0b1111
  if ((mask & wheel) === wheel) return 3
  return -1
}

/** Packs the `count` highest ranks of `mask` into nibbles, skipping up to two ranks. */
function topRanks(mask: number, count: number, skipA = -1, skipB = -1): number {
  let packed = 0
  let found = 0
  for (let rank = 12; rank >= 0 && found < count; rank--) {
    if (rank === skipA || rank === skipB) continue
    if ((mask & (1 << rank)) !== 0) {
      packed = (packed << 4) | rank
      found++
    }
  }
  return packed
}

/**
 * Evaluates 5 to 7 cards and returns a comparable score.
 * Higher is better; equal scores are exact ties.
 */
export function evaluateHand(cards: ArrayLike<number>): number {
  const count = cards.length
  if (count < 5 || count > 7) throw new Error(`evaluateHand expects 5 to 7 cards, received ${count}`)

  rankCounts.fill(0)
  suitCounts.fill(0)
  suitMasks.fill(0)

  let rankMask = 0
  for (let index = 0; index < count; index++) {
    const card = cards[index]
    const rank = card >> 2
    const suit = card & 3
    rankCounts[rank]++
    suitCounts[suit]++
    suitMasks[suit] |= 1 << rank
    rankMask |= 1 << rank
  }

  let flushSuit = -1
  for (let suit = 0; suit < 4; suit++) {
    if (suitCounts[suit] >= 5) {
      flushSuit = suit
      break
    }
  }

  if (flushSuit >= 0) {
    const straightFlushHigh = straightHighFromMask(suitMasks[flushSuit])
    if (straightFlushHigh >= 0) return (HAND.STRAIGHT_FLUSH << 20) | straightFlushHigh
  }

  let quads = 0
  let trips = 0
  let pairs = 0
  for (let rank = 12; rank >= 0; rank--) {
    const rankCount = rankCounts[rank]
    if (rankCount === 4) quadRanks[quads++] = rank
    else if (rankCount === 3) tripRanks[trips++] = rank
    else if (rankCount === 2) pairRanks[pairs++] = rank
  }

  if (quads > 0) {
    const quadRank = quadRanks[0]
    return (HAND.FOUR_OF_A_KIND << 20) | (quadRank << 4) | topRanks(rankMask, 1, quadRank)
  }

  if (trips > 0) {
    const secondTrip = trips > 1 ? tripRanks[1] : -1
    const bestPair = pairs > 0 ? pairRanks[0] : -1
    const pairRank = secondTrip > bestPair ? secondTrip : bestPair
    if (pairRank >= 0) {
      return (HAND.FULL_HOUSE << 20) | (tripRanks[0] << 4) | pairRank
    }
  }

  if (flushSuit >= 0) {
    return (HAND.FLUSH << 20) | topRanks(suitMasks[flushSuit], 5)
  }

  const straightHigh = straightHighFromMask(rankMask)
  if (straightHigh >= 0) return (HAND.STRAIGHT << 20) | straightHigh

  if (trips > 0) {
    return (HAND.THREE_OF_A_KIND << 20) | (tripRanks[0] << 8) | topRanks(rankMask, 2, tripRanks[0])
  }

  if (pairs >= 2) {
    return (
      (HAND.TWO_PAIR << 20) |
      (pairRanks[0] << 12) |
      (pairRanks[1] << 8) |
      topRanks(rankMask, 1, pairRanks[0], pairRanks[1])
    )
  }

  if (pairs === 1) {
    return (HAND.PAIR << 20) | (pairRanks[0] << 12) | topRanks(rankMask, 3, pairRanks[0])
  }

  return (HAND.HIGH_CARD << 20) | topRanks(rankMask, 5)
}

export function handCategory(score: number): HandCategory {
  return (score >>> 20) as HandCategory
}

export function isRoyalFlush(score: number): boolean {
  return handCategory(score) === HAND.STRAIGHT_FLUSH && (score & 0xf) === 12
}

export function handName(score: number): string {
  return isRoyalFlush(score) ? 'Royal Flush' : HAND_CATEGORY_NAMES[handCategory(score)]
}

/* -------------------------------------------------------------------------- */
/* Simulation                                                                 */
/* -------------------------------------------------------------------------- */

export interface SimulateOptions {
  /** Hero's two hole cards. */
  hero: readonly Card[]
  /** 0, 3, 4 or 5 community cards. */
  board?: readonly Card[]
  /** Number of opponents, 1..8 (2..9 players at the table). Defaults to 1. */
  opponents?: number
  /** Optional exact hole cards per opponent; `null` (or missing) means random. */
  villainHands?: ReadonlyArray<readonly Card[] | null>
  /** Monte Carlo iteration budget. Defaults to 15000. */
  iterations?: number
  /** Deterministic seed. Defaults to a random one, which is returned in the result. */
  seed?: number
  /** Chips already in the pot before hero's call (includes the villain's bet). */
  potSize?: number
  /** Chips hero must put in to continue. */
  betToCall?: number
  /** Enumerate every remaining board runout on the turn/river. Defaults to true. */
  exhaustive?: boolean
}

export interface HandCategoryRow {
  category: HandCategory
  name: string
  heroPct: number
  opponentPct: number
}

export interface OutsGroup {
  category: HandCategory
  name: string
  cards: Card[]
}

export interface OutsResult {
  available: boolean
  reason: string | null
  total: number
  groups: OutsGroup[]
  cards: Array<{ card: Card; category: HandCategory }>
}

export interface PotOddsResult {
  potSize: number
  betToCall: number
  /** Bet / (pot + bet), expressed as a percentage. */
  potOddsPct: number
  /** The same threshold, named the way equity is named. */
  requiredEquityPct: number
  equityPct: number
  /** Equity edge in percentage points: equity - required equity. */
  equityEdgePct: number
  /** Expected chips from calling, given hero's current equity. */
  evCall: number
  evFold: number
  profitable: boolean
  /** Pot odds as "pot : bet", e.g. "3.00 : 1". */
  oddsRatio: string
}

export interface SimulationResult {
  mode: 'exhaustive' | 'monte-carlo'
  /** True when every remaining board runout was enumerated. */
  boardExhaustive: boolean
  simulations: number
  boardCompletions: number
  samplesPerCompletion: number
  iterationsRequested: number
  players: number
  opponents: number
  seed: number
  winPct: number
  tiePct: number
  lossPct: number
  /** Win plus half of the tie share, i.e. hero's share of the pot. */
  equityPct: number
  handCategories: HandCategoryRow[]
  outs: OutsResult
  potOdds: PotOddsResult
  currentHand: { category: HandCategory; name: string } | null
  elapsedMs: number
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

/** Small, fast, seedable PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return function random(): number {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function enumerateCompletions(deck: readonly Card[], count: number): Card[][] {
  if (count === 0) return [[]]
  if (count === 1) return deck.map((card) => [card])
  const completions: Card[][] = []
  for (let first = 0; first < deck.length; first++) {
    for (let second = first + 1; second < deck.length; second++) {
      completions.push([deck[first], deck[second]])
    }
  }
  return completions
}

/**
 * Exact outs: every unseen card that, as the next community card, lifts hero's
 * hand into a stronger category. Each out is tagged with the hand it completes.
 * `dead` is a 52-entry mask (1 = unavailable) of cards that cannot be outs,
 * typically the hole cards of known opponents.
 */
export function computeOuts(
  hero: readonly Card[],
  board: readonly Card[],
  dead: Uint8Array = new Uint8Array(DECK_SIZE),
): OutsResult {
  const empty = (reason: string): OutsResult => ({
    available: false,
    reason,
    total: 0,
    groups: [],
    cards: [],
  })

  if (board.length !== 3 && board.length !== 4) {
    return empty(
      board.length === 5 ? 'The river is dealt — no cards left to come.' : 'Outs are counted from the flop or the turn.',
    )
  }

  const known = [...hero, ...board]
  const deadMask = new Uint8Array(DECK_SIZE)
  if (dead.length === DECK_SIZE) deadMask.set(dead)
  for (const card of known) deadMask[card] = 1

  const baseCategory = handCategory(evaluateHand(known))
  const buckets = new Map<HandCategory, Card[]>()
  const cards: Array<{ card: Card; category: HandCategory }> = []

  for (let card = 0; card < DECK_SIZE; card++) {
    if (deadMask[card]) continue
    const category = handCategory(evaluateHand([...known, card]))
    if (category <= baseCategory) continue
    const bucket = buckets.get(category)
    if (bucket) bucket.push(card)
    else buckets.set(category, [card])
    cards.push({ card, category })
  }

  const groups: OutsGroup[] = [...buckets.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([category, groupCards]) => ({
      category,
      name: HAND_CATEGORY_NAMES[category],
      cards: groupCards.sort((a, b) => a - b),
    }))

  return { available: true, reason: null, total: cards.length, groups, cards }
}

/** Pot odds and the EV of calling, given hero's equity percentage. */
export function computePotOdds(equityPct: number, potSize: number, betToCall: number): PotOddsResult {
  const pot = Number.isFinite(potSize) ? Math.max(0, potSize) : 0
  const bet = Number.isFinite(betToCall) ? Math.max(0, betToCall) : 0
  const finalPot = pot + bet
  const requiredEquityPct = finalPot > 0 ? (bet / finalPot) * 100 : 0
  const equity = Number.isFinite(equityPct) ? equityPct / 100 : 0
  const evCall = equity * finalPot - bet

  return {
    potSize: pot,
    betToCall: bet,
    potOddsPct: requiredEquityPct,
    requiredEquityPct,
    equityPct: Number.isFinite(equityPct) ? equityPct : 0,
    equityEdgePct: (Number.isFinite(equityPct) ? equityPct : 0) - requiredEquityPct,
    evCall,
    evFold: 0,
    // Calling when there is nothing to call is never worse than folding.
    profitable: bet === 0 ? true : evCall > 0,
    oddsRatio: bet > 0 ? `${(pot / bet).toFixed(2)} : 1` : '—',
  }
}

function assertDistinct(cards: readonly Card[], label: string): void {
  const seen = new Set<number>()
  for (const card of cards) {
    if (!isCard(card)) throw new Error(`${label} contains an invalid card (${card}).`)
    if (seen.has(card)) throw new Error(`${label} contains the duplicate card ${cardLabel(card)}.`)
    seen.add(card)
  }
}

/**
 * Runs a full equity simulation.
 *
 * - Pre-flop and flop: Monte Carlo sampling of board runouts and unknown hands.
 * - Turn and river: every remaining board runout is enumerated (46 on the turn,
 *   1 on the river); when all opponents' hole cards are known the whole search
 *   is exact and a single pass is enough.
 */
export function simulate(options: SimulateOptions): SimulationResult {
  const startedAt = nowMs()

  const hero = options.hero ?? []
  if (hero.length !== 2) throw new Error('Hero must have exactly two hole cards.')

  const board = options.board ?? []
  if (board.length !== 0 && board.length !== 3 && board.length !== 4 && board.length !== 5) {
    throw new Error('The board must hold 0, 3, 4 or 5 cards.')
  }

  const opponents = Math.trunc(options.opponents ?? 1)
  if (!Number.isFinite(opponents) || opponents < 1 || opponents > 8) {
    throw new Error('Opponents must be between 1 and 8 (2 to 9 players).')
  }

  if (options.villainHands && options.villainHands.length !== opponents) {
    throw new Error('Villain hands must be provided for every opponent or for none.')
  }

  const villainHands: Array<readonly Card[] | null> = []
  for (let seat = 0; seat < opponents; seat++) {
    const hand = options.villainHands?.[seat] ?? null
    if (hand && hand.length !== 2) throw new Error(`Villain ${seat + 1} must have exactly two hole cards.`)
    villainHands.push(hand)
  }

  assertDistinct(hero, 'Hero hand')
  assertDistinct(board, 'Board')
  const knownVillainCards: Card[] = []
  for (const hand of villainHands) {
    if (!hand) continue
    assertDistinct(hand, 'Villain hand')
    knownVillainCards.push(hand[0], hand[1])
  }
  assertDistinct([...hero, ...board, ...knownVillainCards], 'Table')

  const iterationsRequested = clamp(Math.trunc(options.iterations ?? DEFAULT_ITERATIONS), 1, MAX_ITERATIONS)
  const seed = (options.seed ?? Math.floor(Math.random() * 0xffffffff)) >>> 0
  const rng = mulberry32(seed)

  const dead = new Uint8Array(DECK_SIZE)
  for (const card of hero) dead[card] = 1
  for (const card of board) dead[card] = 1
  for (const card of knownVillainCards) dead[card] = 1

  const deck: Card[] = []
  for (let card = 0; card < DECK_SIZE; card++) if (!dead[card]) deck.push(card)

  const cardsToCome = 5 - board.length
  const allVillainsKnown = villainHands.every((hand) => hand !== null)
  const boardExhaustive = (options.exhaustive ?? true) && cardsToCome <= 1

  const heroCatCounts = new Float64Array(9)
  const oppCatCounts = new Float64Array(9)
  const boardCards = new Uint8Array(5)
  for (let index = 0; index < board.length; index++) boardCards[index] = board[index]

  const scratchPool = new Uint8Array(DECK_SIZE)
  const heroHand = new Uint8Array(7)
  const opponentHand = new Uint8Array(7)
  heroHand[0] = hero[0]
  heroHand[1] = hero[1]

  let simulations = 0
  let wins = 0
  let ties = 0
  let equitySum = 0

  const runOne = (pool: Uint8Array, poolLength: number): void => {
    heroHand[2] = boardCards[0]
    heroHand[3] = boardCards[1]
    heroHand[4] = boardCards[2]
    heroHand[5] = boardCards[3]
    heroHand[6] = boardCards[4]

    const heroScore = evaluateHand(heroHand)
    heroCatCounts[handCategory(heroScore)] += 1

    let best = heroScore
    let bestCount = 1
    let drawIndex = 0

    for (let seat = 0; seat < opponents; seat++) {
      const known = villainHands[seat]
      let first: number
      let second: number

      if (known) {
        first = known[0]
        second = known[1]
      } else {
        const firstIndex = drawIndex + ((rng() * (poolLength - drawIndex)) | 0)
        first = pool[firstIndex]
        pool[firstIndex] = pool[drawIndex]
        pool[drawIndex] = first
        drawIndex++

        const secondIndex = drawIndex + ((rng() * (poolLength - drawIndex)) | 0)
        second = pool[secondIndex]
        pool[secondIndex] = pool[drawIndex]
        pool[drawIndex] = second
        drawIndex++
      }

      opponentHand[0] = first
      opponentHand[1] = second
      opponentHand[2] = boardCards[0]
      opponentHand[3] = boardCards[1]
      opponentHand[4] = boardCards[2]
      opponentHand[5] = boardCards[3]
      opponentHand[6] = boardCards[4]

      const score = evaluateHand(opponentHand)
      oppCatCounts[handCategory(score)] += 1

      if (score > best) {
        best = score
        bestCount = 1
      } else if (score === best) {
        bestCount += 1
      }
    }

    simulations++
    if (heroScore === best) {
      if (bestCount === 1) wins++
      else ties++
      equitySum += 1 / bestCount
    }
  }

  let boardCompletions = 0
  let samplesPerCompletion = 0

  if (boardExhaustive) {
    const completions = enumerateCompletions(deck, cardsToCome)
    boardCompletions = completions.length
    samplesPerCompletion = allVillainsKnown
      ? 1
      : Math.max(1, Math.round(iterationsRequested / Math.max(1, boardCompletions)))

    for (const completion of completions) {
      for (let index = 0; index < cardsToCome; index++) boardCards[board.length + index] = completion[index]

      for (let sample = 0; sample < samplesPerCompletion; sample++) {
        let poolLength = 0
        for (let index = 0; index < deck.length; index++) {
          const card = deck[index]
          let used = false
          for (let slot = 0; slot < cardsToCome; slot++) {
            if (completion[slot] === card) {
              used = true
              break
            }
          }
          if (!used) scratchPool[poolLength++] = card
        }
        runOne(scratchPool, poolLength)
      }
    }
  } else {
    samplesPerCompletion = 1

    for (let iteration = 0; iteration < iterationsRequested; iteration++) {
      let poolLength = 0
      for (let index = 0; index < deck.length; index++) scratchPool[poolLength++] = deck[index]

      for (let slot = 0; slot < cardsToCome; slot++) {
        const pick = slot + ((rng() * (poolLength - slot)) | 0)
        const card = scratchPool[pick]
        scratchPool[pick] = scratchPool[slot]
        scratchPool[slot] = card
        boardCards[board.length + slot] = card
      }

      const remaining = poolLength - cardsToCome
      for (let slot = 0; slot < cardsToCome; slot++) scratchPool[slot] = scratchPool[poolLength - 1 - slot]
      runOne(scratchPool, remaining)
    }
  }

  if (simulations === 0) throw new Error('Simulation produced no samples.')

  const winPct = (wins / simulations) * 100
  const tiePct = (ties / simulations) * 100
  const lossPct = ((simulations - wins - ties) / simulations) * 100
  const equityPct = (equitySum / simulations) * 100

  const handCategories: HandCategoryRow[] = HAND_CATEGORY_NAMES.map((name, category) => ({
    category: category as HandCategory,
    name,
    heroPct: (heroCatCounts[category] / simulations) * 100,
    opponentPct: (oppCatCounts[category] / (simulations * opponents)) * 100,
  }))

  const knownCards = [...hero, ...board]
  const currentScore = knownCards.length >= 5 ? evaluateHand(knownCards) : null

  const outsDead = new Uint8Array(DECK_SIZE)
  for (const card of knownVillainCards) outsDead[card] = 1
  const outs = computeOuts(hero, board, outsDead)

  return {
    mode: boardExhaustive && allVillainsKnown ? 'exhaustive' : 'monte-carlo',
    boardExhaustive,
    simulations,
    boardCompletions,
    samplesPerCompletion,
    iterationsRequested,
    players: opponents + 1,
    opponents,
    seed,
    winPct,
    tiePct,
    lossPct,
    equityPct,
    handCategories,
    outs,
    potOdds: computePotOdds(equityPct, options.potSize ?? 0, options.betToCall ?? 0),
    currentHand: currentScore === null ? null : { category: handCategory(currentScore), name: handName(currentScore) },
    elapsedMs: nowMs() - startedAt,
  }
}
