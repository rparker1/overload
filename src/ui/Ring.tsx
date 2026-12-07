import { motion } from 'motion/react'
import { useId, type ReactNode } from 'react'
import { easeOutExpo } from './motion'

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

export function Ring({ value, size, stroke = 8, children }: { value: number; size: number; stroke?: number; children?: ReactNode }) {
  const v = clamp01(value)
  const id = useId()
  const r = 50 - stroke / 2
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FF8A50" />
            <stop offset="1" stopColor="#FF2E00" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={stroke} />
        <circle cx="50" cy="50" r={r - stroke - 3} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth={0.8} strokeDasharray="0.8 4" />
        <motion.circle
          data-arc={String(v)}
          cx="50" cy="50" r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round"
          transform="rotate(-90 50 50)"
          initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(v, 0.001) }}
          transition={{ duration: 1.2, ease: easeOutExpo, delay: 0.15 }}
        />
      </svg>
      <div className="ring-inner">{children}</div>
    </div>
  )
}
