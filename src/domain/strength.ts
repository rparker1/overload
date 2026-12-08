import type { Exercise, Profile, WorkSet, Workout } from './types'

export const MAX_E1RM_REPS = 12

/** Epley estimated one-rep max; null outside 1–12 reps. */
export function e1rm(kg: number, reps: number): number | null {
  if (!(reps >= 1 && reps <= MAX_E1RM_REPS) || !(kg > 0)) return null
  return reps === 1 ? kg : kg * (1 + reps / 30)
}

export function roundTo(x: number, step: number): number {
  return Math.round(x / step) * step
}

/** Added weight is kept to the plate step: an exact figure would give away bodyweight to anyone who sees the workout. */
export const roundAdded = (kg: number, ex: Exercise) => Math.round(roundTo(kg, ex.incrementKg > 0 ? ex.incrementKg : 2.5) * 100) / 100

/** Latest bodyweight on or before `date`; earliest entry if all are later. */
export function bodyweightOn(profile: Profile | null, date: string): number | null {
  const entries = [...(profile?.bodyweights ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  if (!entries.length) return null
  const before = entries.filter((e) => e.date <= date)
  return (before.length ? before[before.length - 1] : entries[0]).kg
}

export function workingSets(w: Workout, exerciseId: string): WorkSet[] {
  return w.sets.filter((s) => s.exerciseId === exerciseId && s.done && !s.warmup)
}

/** Load lifted in a set: added weight plus bodyweight where the exercise carries it. */
export function setLoad(s: WorkSet, ex: Exercise, bodyweight: number | null): number | null {
  if (!ex.addBodyweight) return s.kg
  return bodyweight == null ? null : bodyweight + s.kg
}

/** One number per session: best e1RM (weighted), best reps (bodyweight-reps) or best seconds (timed). */
export function sessionMetric(w: Workout, ex: Exercise, profile: Profile | null): number | null {
  const sets = workingSets(w, ex.id)
  if (!sets.length) return null
  if (ex.type === 'bodyweight-reps') return Math.max(...sets.map((s) => s.reps))
  if (ex.type === 'timed') return Math.max(...sets.map((s) => s.seconds ?? 0))
  if (ex.type === 'distance') return Math.max(...sets.map((s) => s.metres ?? 0))
  const bw = bodyweightOn(profile, w.date)
  const values = sets
    .map((s) => {
      const load = setLoad(s, ex, bw)
      return load == null ? null : e1rm(load, s.reps)
    })
    .filter((v): v is number => v != null)
  return values.length ? Math.max(...values) : null
}
