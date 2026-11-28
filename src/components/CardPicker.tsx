'use client'

import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { RANKS, makeCard, type Card } from '@/lib/pokerEngine'
import { SUIT_NAMES, SuitGlyph, suitGlowClass } from './PlayingCard'

export type PickerTarget = { kind: 'hero' | 'board' | 'villain'; index: number }

const SUIT_ROWS = [0, 1, 2, 3]
const RANK_COLUMNS = Array.from({ length: 13 }, (_, index) => index)

interface CardPickerProps {
  target: PickerTarget | null
  title: string
  used: readonly Card[]
  fourColor: boolean
  canClear: boolean
  onPick: (card: Card) => void
  onClear: () => void
  onClose: () => void
}

export function CardPicker({
  target,
  title,
  used,
  fourColor,
  canClear,
  onPick,
  onClear,
  onClose,
}: CardPickerProps) {
  useEffect(() => {
    if (!target) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [target, onClose])

  return (
    <AnimatePresence>
      {target && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6"
        >
          <button
            type="button"
            aria-label="Close card picker"
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-felt-950/85 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-felt-900 shadow-2xl shadow-black/70"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-emerald-50">{title}</h2>
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">
                  pick from the 52-card deck · dealt cards disabled
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {canClear && (
                  <button
                    type="button"
                    onClick={onClear}
                    className="rounded-md border border-white/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400 transition hover:border-rose-300/40 hover:text-rose-200"
                  >
                    clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="grid h-7 w-7 place-items-center rounded-md border border-white/10 text-slate-400 transition hover:border-white/25 hover:text-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-4">
              <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1">
                {SUIT_ROWS.map((suit) =>
                  RANK_COLUMNS.map((rank) => {
                    const card = makeCard(rank, suit)
                    const dealt = used.includes(card)
                    const rankLabel = rank === 8 ? '10' : RANKS[rank]

                    return (
                      <button
                        key={card}
                        type="button"
                        disabled={dealt}
                        onClick={() => onPick(card)}
                        aria-label={`${rankLabel} of ${SUIT_NAMES[suit]}${dealt ? ' — already dealt' : ''}`}
                        className={`relative flex aspect-[5/7] flex-col items-center justify-center gap-[1px] rounded-[3px] border transition ${
                          dealt
                            ? 'cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-700'
                            : `border-white/10 bg-white/[0.06] hover:-translate-y-0.5 hover:border-emerald-300/60 hover:bg-white/[0.12] ${suitGlowClass(suit, fourColor)}`
                        }`}
                      >
                        <span className="font-mono text-[10px] font-bold leading-none">{rankLabel}</span>
                        <SuitGlyph suit={suit} className="h-2.5 w-2.5" />
                        {dealt && <span className="absolute inset-0 grid place-items-center text-[9px] text-slate-600">×</span>}
                      </button>
                    )
                  }),
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
