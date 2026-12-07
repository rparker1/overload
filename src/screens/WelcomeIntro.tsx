import { motion } from 'motion/react'
import { easeOutExpo } from '../ui/motion'

export function WelcomeIntro({ onStart }: { onStart: () => void }) {
  return (
    <main className="screen intro">
      <motion.div className="intro-overload" initial={{ scale: 0.05, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.6, ease: easeOutExpo }} />
      <motion.h1 className="intro-title num" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.5 } } }} aria-label="Overload">
        {'Overload'.split('').map((c, i) => (
          <motion.span key={i} aria-hidden="true" variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: easeOutExpo } } }}>{c}</motion.span>
        ))}
      </motion.h1>
      <motion.p className="intro-sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 0.8 }}>
        Train. Measure. Level up.
      </motion.p>
      <motion.button type="button" className="btn-primary intro-cta" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.4, duration: 0.7, ease: easeOutExpo }} whileTap={{ scale: 0.96 }} onClick={onStart}>Get started</motion.button>
    </main>
  )
}
