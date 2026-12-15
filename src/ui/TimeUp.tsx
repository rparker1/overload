import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useReducedMotionSafe } from './motion'

export type Flash = { id: number; title: string; sub: string }

/** A flash that fits the timer's end only if it ended just now, not while the app was closed. */
export const FRESH_MS = 5000
const SHOW_MS = 2600

/** Buzz where the phone allows it (Android; iOS Safari has no vibration API). */
export function buzz() {
  try { navigator.vibrate?.([250, 120, 250]) } catch { /* not allowed */ }
}

/**
 * Full-screen flash when a timer ends: the beep is easy to miss in a gym and iPhones on silent mute it.
 * Tap to dismiss; it clears itself after a couple of seconds.
 */
export function TimeUp({ flash, onDone }: { flash: Flash | null; onDone: () => void }) {
  const still = useReducedMotionSafe()
  useEffect(() => {
    if (!flash) return
    const id = setTimeout(onDone, SHOW_MS)
    return () => clearTimeout(id)
  }, [flash, onDone])
  return (
    <AnimatePresence>
      {flash && (
        <motion.div key={flash.id} className="time-up" role="alert" onClick={onDone}
          initial={{ opacity: 0 }} animate={still ? { opacity: 1 } : { opacity: [0, 1, 0.55, 1, 0.55, 1] }} exit={{ opacity: 0, transition: { duration: 0.2 } }}
          transition={still ? { duration: 0.15 } : { duration: 1.4, times: [0, 0.12, 0.35, 0.55, 0.75, 1] }}>
          <motion.span className="time-up-title" initial={still ? false : { scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}>
            {flash.title}
          </motion.span>
          <span className="time-up-sub">{flash.sub}</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
