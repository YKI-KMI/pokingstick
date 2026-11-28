'use client'

import { motion } from 'framer-motion'

const SPRING = { type: 'spring', stiffness: 150, damping: 24, mass: 0.6 } as const

const clampPct = (value: number): number => (Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0)

interface EquityBarProps {
  winPct: number
  tiePct: number
  lossPct: number
  pending?: boolean
}

export function EquityBar({ winPct, tiePct, lossPct, pending }: EquityBarProps) {
  const win = clampPct(winPct)
  const tie = clampPct(tiePct)
  const loss = clampPct(lossPct)

  return (
    <div
      role="img"
      aria-label={`Win ${win.toFixed(1)}%, tie ${tie.toFixed(1)}%, loss ${loss.toFixed(1)}%`}
      className="relative h-3 overflow-hidden rounded-full bg-rose-500/70 ring-1 ring-inset ring-white/10"
    >
      <motion.div
        initial={false}
        animate={{ width: `${win}%` }}
        transition={SPRING}
        className="absolute inset-y-0 left-0 bg-[linear-gradient(90deg,#059669,#34d399)]"
      />
      <motion.div
        initial={false}
        animate={{ left: `${win}%`, width: `${tie}%` }}
        transition={SPRING}
        className="absolute inset-y-0 bg-[linear-gradient(90deg,#f59e0b,#fbbf24)]"
      />
      <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent_0_6px,rgba(0,0,0,0.12)_6px_7px)] opacity-60" />
      {pending && (
        <motion.div
          className="pointer-events-none absolute inset-0 bg-felt-950/40"
          animate={{ opacity: [0.1, 0.45, 0.1] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
    </div>
  )
}
