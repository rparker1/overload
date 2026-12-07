import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { stagger } from '../ui/motion'
import type { Exercise, WorkSet, WeightUnit } from '../domain/types'
import { fmtDistance, fmtDuration, fmtPace, fmtWeight } from '../domain/units'

/** Screen wrapper: staggers its glass children in and rises as a whole on tab change. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <motion.main className="screen" variants={stagger} initial="hidden" animate="show"
      exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }}>
      {children}
    </motion.main>
  )
}

/** A stored kg weight in the user's unit. */
export const kg = (v: number, u: WeightUnit = 'kg') => fmtWeight(v, u)
export const half = (v: number) => Math.round(v * 2) / 2

export function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

/** `bw` turns a bodyweight exercise's added weight into the total moved. */
export function setLabel(s: WorkSet, ex: Exercise, bw: number | null = null, u: WeightUnit = 'kg') {
  if (ex.type === 'timed') return fmtDuration(s.seconds ?? 0)
  if (ex.type === 'distance') return `${fmtDistance(s.metres ?? 0, u)} in ${fmtDuration(s.seconds ?? 0)}${s.metres ? ` (${fmtPace(s.seconds ?? 0, s.metres, u)})` : ''}`
  if (ex.type === 'bodyweight-reps') return `${s.reps} reps`
  if (ex.addBodyweight) return `${bw != null ? kg(bw + s.kg, u) : `BW + ${kg(s.kg, u)}`} × ${s.reps}`
  return `${kg(s.kg, u)} × ${s.reps}`
}

export const clock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000))
  const [h, m, s] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60]
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`
}
