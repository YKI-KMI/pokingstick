'use client'

import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { RANKS, cardRank, cardSuit, type Card } from '@/lib/pokerEngine'

export type CardSize = 'sm' | 'md' | 'lg'

export const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'] as const

const HEART_PATH =
  'M12 20.8C9.9 19.2 3.2 14.3 3.2 9.6A4.9 4.9 0 0 1 12 6.8A4.9 4.9 0 0 1 20.8 9.6C20.8 14.3 14.1 19.2 12 20.8Z'

/** Hand-drawn pips; four shapes on a 24×24 grid. */
export function SuitGlyph({ suit, className }: { suit: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={className}>
      {suit === 0 && (
        <g>
          <path d={HEART_PATH} transform="rotate(180 12 12)" />
          <path d="M10.7 13.4h2.6l1.2 7.6h-5z" />
        </g>
      )}
      {suit === 1 && <path d={HEART_PATH} />}
      {suit === 2 && <path d="M12 2.6 20.2 12 12 21.4 3.8 12Z" />}
      {suit === 3 && (
        <g>
          <circle cx="12" cy="7.3" r="3.7" />
          <circle cx="6.4" cy="13.6" r="3.7" />
          <circle cx="17.6" cy="13.6" r="3.7" />
          <path d="M10.8 13.2h2.4l1.2 7.8h-4.8z" />
        </g>
      )}
    </svg>
  )
}

/** Ink colour for pips printed on the white card face. */
export function suitInkClass(suit: number, fourColor: boolean): string {
  switch (suit) {
    case 1:
      return 'text-rose-600'
    case 2:
      return fourColor ? 'text-sky-600' : 'text-rose-600'
    case 3:
      return fourColor ? 'text-emerald-600' : 'text-slate-900'
    default:
      return 'text-slate-900'
  }
}

/** Light-on-dark pip colour, used by the card picker. */
export function suitGlowClass(suit: number, fourColor: boolean): string {
  switch (suit) {
    case 1:
      return 'text-rose-400'
    case 2:
      return fourColor ? 'text-sky-300' : 'text-rose-400'
    case 3:
      return fourColor ? 'text-emerald-300' : 'text-slate-200'
    default:
      return 'text-slate-100'
  }
}

const SIZES: Record<CardSize, { frame: string; rank: string; pip: string; center: string; compact: boolean }> = {
  sm: {
    frame: 'h-[44px] w-[32px] rounded-[4px]',
    rank: 'text-[9px]',
    pip: 'h-[5px] w-[5px]',
    center: 'h-3 w-3',
    compact: true,
  },
  md: {
    frame: 'h-[76px] w-[54px] rounded-[6px] sm:h-[88px] sm:w-[62px]',
    rank: 'text-[13px] sm:text-[14px]',
    pip: 'h-[7px] w-[7px]',
    center: 'h-5 w-5 sm:h-[22px] sm:w-[22px]',
    compact: false,
  },
  lg: {
    frame: 'h-[100px] w-[71px] rounded-[8px] sm:h-[122px] sm:w-[87px]',
    rank: 'text-[16px] sm:text-[19px]',
    pip: 'h-2 w-2 sm:h-[9px] sm:w-[9px]',
    center: 'h-7 w-7 sm:h-9 sm:w-9',
    compact: false,
  },
}

export const CARD_FRAME_CLASS: Record<CardSize, string> = {
  sm: SIZES.sm.frame,
  md: SIZES.md.frame,
  lg: SIZES.lg.frame,
}

interface PlayingCardProps {
  card: Card
  fourColor: boolean
  size?: CardSize
  onClick?: () => void
}

export function PlayingCard({ card, fourColor, size = 'md', onClick }: PlayingCardProps) {
  const rank = cardRank(card)
  const suit = cardSuit(card)
  const rankLabel = rank === 8 ? '10' : RANKS[rank]
  const scale = SIZES[size]
  const ink = suitInkClass(suit, fourColor)

  const face = (
    <span className="relative block h-full w-full overflow-hidden rounded-[inherit] bg-[linear-gradient(155deg,#ffffff_0%,#f3f7fa_58%,#dde6ee_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-1px_0_rgba(15,23,42,0.12)]">
      <span className={`absolute left-[3px] top-[2px] flex flex-col items-center leading-none ${ink}`}>
        <span className={`font-mono font-bold tracking-[-0.05em] ${scale.rank}`}>{rankLabel}</span>
        <SuitGlyph suit={suit} className={`mt-[1px] ${scale.pip}`} />
      </span>
      {!scale.compact && (
        <SuitGlyph
          suit={suit}
          className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-90 ${scale.center} ${ink}`}
        />
      )}
      {!scale.compact && (
        <span className={`absolute bottom-[2px] right-[3px] flex rotate-180 flex-col items-center leading-none ${ink}`}>
          <span className={`font-mono font-bold tracking-[-0.05em] ${scale.rank}`}>{rankLabel}</span>
          <SuitGlyph suit={suit} className={`mt-[1px] ${scale.pip}`} />
        </span>
      )}
    </span>
  )

  const frame = `relative block select-none ${scale.frame} ring-1 ring-black/40 shadow-[0_12px_20px_-14px_rgba(0,0,0,0.95)]`
  const label = `${rankLabel} of ${SUIT_NAMES[suit]}`

  if (!onClick) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -10, rotate: -3 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 24 }}
        className={frame}
        role="img"
        aria-label={label}
      >
        {face}
      </motion.div>
    )
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={`${label} — change card`}
      initial={{ opacity: 0, y: -10, rotate: -3 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 240, damping: 24 }}
      className={`${frame} cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400`}
    >
      {face}
    </motion.button>
  )
}

export function EmptyCardSlot({
  size = 'md',
  label,
  onClick,
}: {
  size?: CardSize
  label: string
  onClick?: () => void
}) {
  const frame = `grid place-items-center border border-dashed border-white/15 bg-white/[0.02] transition ${CARD_FRAME_CLASS[size]}`

  if (!onClick) {
    return <span aria-hidden="true" className={`${frame} opacity-40`} />
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${frame} group hover:border-emerald-300/60 hover:bg-emerald-300/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400`}
    >
      <Plus className="h-3.5 w-3.5 text-slate-600 transition group-hover:text-emerald-300" />
    </button>
  )
}
