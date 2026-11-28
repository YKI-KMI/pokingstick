'use client'

import { motion } from 'framer-motion'
import { RANKS, cardRank, cardSuit, type Card } from '@/lib/pokerEngine'

export type CardSize = 'xs' | 'sm' | 'md' | 'lg'

const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'] as const

const HEART_PATH =
  'M12 20.8C9.9 19.2 3.2 14.3 3.2 9.6A4.9 4.9 0 0 1 12 6.8A4.9 4.9 0 0 1 20.8 9.6C20.8 14.3 14.1 19.2 12 20.8Z'

/** Hand-drawn pips on a 24×24 grid. */
function SuitGlyph({ suit, className }: { suit: number; className?: string }) {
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

function inkClass(suit: number, fourColor: boolean): string {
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

const SIZES: Record<
  CardSize,
  { frame: string; rank: string; pip: string; center: string; compact: boolean }
> = {
  xs: {
    frame: 'h-[40px] w-[29px] rounded-[3px] sm:h-[46px] sm:w-[33px]',
    rank: 'text-[8px] sm:text-[9px]',
    pip: 'h-[5px] w-[5px]',
    center: 'h-3 w-3',
    compact: true,
  },
  sm: {
    frame: 'h-[58px] w-[41px] rounded-[4px] sm:h-[66px] sm:w-[47px]',
    rank: 'text-[11px] sm:text-[12px]',
    pip: 'h-[6px] w-[6px]',
    center: 'h-4 w-4',
    compact: false,
  },
  md: {
    frame: 'h-[72px] w-[51px] rounded-[6px] sm:h-[86px] sm:w-[61px]',
    rank: 'text-[13px] sm:text-[15px]',
    pip: 'h-[7px] w-[7px]',
    center: 'h-5 w-5 sm:h-6 sm:w-6',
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

interface PlayingCardProps {
  card: Card
  fourColor: boolean
  size?: CardSize
  faceDown?: boolean
}

export function PlayingCard({ card, fourColor, size = 'md', faceDown = false }: PlayingCardProps) {
  const rank = cardRank(card)
  const suit = cardSuit(card)
  const rankLabel = rank === 8 ? '10' : RANKS[rank]
  const scale = SIZES[size]
  const ink = inkClass(suit, fourColor)
  const frame = `relative block select-none ${scale.frame} ring-1 ring-black/40 shadow-[0_10px_18px_-12px_rgba(0,0,0,0.95)]`

  const face = faceDown ? (
    <span className="relative block h-full w-full overflow-hidden rounded-[inherit] bg-[linear-gradient(150deg,#0d3a2d,#072820_55%,#041c15)]">
      <span className="absolute inset-[10%] rounded-[2px] border border-emerald-200/20 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.07)_0_3px,transparent_3px_6px)]" />
      <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(52,211,153,0.16),transparent_70%)]" />
    </span>
  ) : (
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
        <span
          className={`absolute bottom-[2px] right-[3px] flex rotate-180 flex-col items-center leading-none ${ink}`}
        >
          <span className={`font-mono font-bold tracking-[-0.05em] ${scale.rank}`}>{rankLabel}</span>
          <SuitGlyph suit={suit} className={`mt-[1px] ${scale.pip}`} />
        </span>
      )}
    </span>
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: -8, rotate: -2 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className={frame}
      role="img"
      aria-label={faceDown ? 'Face-down card' : `${rankLabel} of ${SUIT_NAMES[suit]}`}
    >
      {face}
    </motion.div>
  )
}
