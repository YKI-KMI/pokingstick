import { DECK_SIZE, type Card } from './pokerEngine'

/** Every card that is not in `used`, in deck order. */
export function remainingDeck(used: readonly Card[]): Card[] {
  const taken = new Set(used)
  const deck: Card[] = []
  for (let card = 0; card < DECK_SIZE; card++) if (!taken.has(card)) deck.push(card)
  return deck
}

/** Draws `count` distinct cards that do not appear in `used`. */
export function drawRandom(used: readonly Card[], count: number): Card[] {
  const deck = remainingDeck(used)
  for (let index = deck.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    const card = deck[index]
    deck[index] = deck[swap]
    deck[swap] = card
  }
  return deck.slice(0, Math.max(0, count))
}
