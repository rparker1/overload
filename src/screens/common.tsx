import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { stagger } from '../ui/motion'

/** Screen wrapper: staggers its glass children in and rises as a whole on tab change. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <motion.main className="screen" variants={stagger} initial="hidden" animate="show"
      exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }}>
      {children}
    </motion.main>
  )
}

export const kg = (v: number) => `${Number(v.toFixed(1)).toLocaleString('en-GB')} kg`
export const half = (v: number) => Math.round(v * 2) / 2

export function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
