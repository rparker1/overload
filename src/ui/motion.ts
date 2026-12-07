import { useReducedMotion, type Transition, type Variants } from 'motion/react'

export const spring: Transition = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 }
export const softSpring: Transition = { type: 'spring', stiffness: 160, damping: 24 }
export const easeOutExpo = [0.16, 1, 0.3, 1] as const

export const fadeRise: Variants = {
  hidden: { opacity: 0, y: 14, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: spring },
}
export const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.04 } } }
export const press = { whileTap: { scale: 0.94 }, transition: spring }

/** True when the phone's Reduce Motion setting is on. */
export const useReducedMotionSafe = () => useReducedMotion() ?? false
