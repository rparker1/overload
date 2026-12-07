import { motion } from 'motion/react'

export function BandMeter({ index, count }: { index: number; count: number }) {
  return (
    <div className="band" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <motion.i key={i} className={i === index ? 'on' : i < index ? 'f' : ''}
          initial={{ opacity: 0, scaleX: 0.3 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ delay: 0.2 + i * 0.07, type: 'spring', stiffness: 300, damping: 22 }} />
      ))}
    </div>
  )
}
