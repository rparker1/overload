import { motion } from 'motion/react'
import { easeOutExpo, softSpring } from './motion'

/** Semicircle dial, 0–1. */
export function Gauge({ value }: { value: number }) {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))
  return (
    <svg viewBox="0 0 110 60" width="100%" aria-hidden="true">
      <path d="M10 52 A45 45 0 0 1 100 52" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="1.2" strokeDasharray="1 3" />
      <motion.path d="M14 52 A41 41 0 0 1 96 52" fill="none" stroke="#FF4A1C" strokeWidth="2.5" strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(v, 0.001) }} transition={{ duration: 1.1, ease: easeOutExpo, delay: 0.2 }} />
      <g transform="translate(55 52)">
        <motion.g initial={{ rotate: -90 }} animate={{ rotate: -90 + 180 * v }} transition={{ ...softSpring, delay: 0.25 }}>
          <circle r="34" fill="none" />
          <line x1="0" y1="0" x2="0" y2="-34" stroke="#FF4A1C" strokeWidth="2" strokeLinecap="round" />
        </motion.g>
        <circle r="3.5" fill="#FF4A1C" />
      </g>
    </svg>
  )
}
