import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { stagger } from '../ui/motion'
import type { Exercise, WorkSet, WeightUnit, Workout } from '../domain/types'
import { distUnit, fmtDistance, fmtDuration, fmtPace, fmtWeight, fromKg, fromMetres } from '../domain/units'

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

/** Per-exercise progress metric: its name, its unit, and a value in that unit. */
export const metricName = (ex: Exercise) => (ex.type === 'distance' ? 'Longest distance' : ex.type === 'timed' ? 'Best hold' : ex.type === 'bodyweight-reps' ? 'Best set' : 'Estimated max')
export const unit = (ex: Exercise, u: WeightUnit) => (ex.type === 'distance' ? distUnit(u) : ex.type === 'timed' ? 's' : ex.type === 'bodyweight-reps' ? 'reps' : u)
export const fmt = (ex: Exercise, v: number, u: WeightUnit) =>
  ex.type === 'distance' ? Math.round(fromMetres(v, u) * 100) / 100 : ex.type === 'weighted' ? half(fromKg(v, u)) : Math.round(v)
export const shortDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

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

const hhmm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
/** "1 h 08 min", "45 min", "under 1 min". */
export const fmtTaken = (ms: number) => {
  const m = Math.round(ms / 60_000)
  return m < 1 ? 'under 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}
/** A workout's date, start and finish times and time taken, for history. Times are null on workouts from before they were kept. */
export function workoutTimes(w: Pick<Workout, 'date' | 'startedAt' | 'finishedAt' | 'activeMs'>) {
  return {
    date: new Date(w.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    started: w.startedAt != null ? hhmm(w.startedAt) : null,
    finished: w.finishedAt != null ? hhmm(w.finishedAt) : null,
    taken: w.activeMs != null ? fmtTaken(w.activeMs) : null,
  }
}

/** Date, started, finished and time taken as a small grid; times show a dash on older workouts. */
export function WorkoutTimes({ w }: { w: Pick<Workout, 'date' | 'startedAt' | 'finishedAt' | 'activeMs'> }) {
  const t = workoutTimes(w)
  const cells: [string, string | null][] = [['Date', t.date], ['Time taken', t.taken], ['Started', t.started], ['Finished', t.finished]]
  return (
    <dl className="wk-times" aria-label="Workout times">
      {cells.map(([k, v]) => <div key={k}><dt className="lb">{k}</dt><dd className={k === 'Date' ? undefined : 'num'}>{v ?? '–'}</dd></div>)}
    </dl>
  )
}
