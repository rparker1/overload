import { motion } from 'motion/react'
import { easeOutExpo } from './motion'

export function TickBar({ value }: { value: number }) {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))
  return (
    <div className="tickbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <div className="ticks" />
      <motion.div className="tickbar-track" initial={{ x: '0%' }} animate={{ x: `${v * 100}%` }} transition={{ duration: 1.1, ease: easeOutExpo, delay: 0.2 }}>
        <span className="tickbar-marker" />
      </motion.div>
    </div>
  )
}
