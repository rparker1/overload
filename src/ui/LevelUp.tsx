import { motion } from 'motion/react'
import { useState } from 'react'
import { Ring } from './Ring'
import { easeOutExpo } from './motion'

const PARTICLES = 32

/** Full-screen level-up moment. Tap anywhere to dismiss. */
/** Sparks that burst outward from the centre; none when the phone asks for reduced motion. */
export function useSparks() {
  const [sparks] = useState(() => {
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    return Array.from({ length: calm ? 0 : PARTICLES }, (_, i) => {
      const a = (i / PARTICLES) * Math.PI * 2 + Math.random() * 0.3
      const d = 110 + Math.random() * 90
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 3 + Math.random() * 5, delay: 0.45 + Math.random() * 0.15 }
    })
  })
  return sparks.map((p, i) => (
    <motion.span key={i} data-particle className="spark" style={{ width: p.s, height: p.s }}
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: p.x, y: p.y, opacity: 0, scale: 0.3 }}
      transition={{ duration: 1.3, ease: easeOutExpo, delay: p.delay }} />
  ))
}

/** Full-screen level-up moment. Tap anywhere to dismiss. */
export function LevelUp({ level, onDone }: { level: number; onDone: () => void }) {
  const sparks = useSparks()
  return (
    <motion.div className="levelup" role="dialog" aria-modal="true" aria-label={`Level ${level}`} onClick={onDone}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div className="levelup-glow" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.2, ease: easeOutExpo }} />
      <div className="levelup-core">
        {sparks}
        <Ring value={1} size={200} stroke={6}>
          <div className="hero-cap">LEVEL UP</div>
          <motion.div className="num levelup-num" initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}
            transition={{ delay: 0.55, type: 'spring', stiffness: 260, damping: 18 }}>{level}</motion.div>
        </Ring>
      </div>
      <motion.div className="levelup-title" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.6, ease: easeOutExpo }}>Level {level}</motion.div>
      <motion.div className="lb" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>Tap to continue</motion.div>
    </motion.div>
  )
}
