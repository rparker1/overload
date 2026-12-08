import { workingSets } from './strength'
import type { Aim, Exercise, WeightUnit, Workout } from './types'
import { LB, fmtDuration, fmtWeight } from './units'

export interface Suggestion { kg: number | null; targetReps?: number; targetSeconds?: number; metres?: number; reason: string }


/** Double progression. `history` is newest first. */
export function suggestNext(ex: Exercise, history: Workout[], unit: WeightUnit = 'kg'): Suggestion | null {
  const step = unit === 'lb' ? 5 * LB : ex.incrementKg // pound users load 5 lb at a time
  const fmt = (kg: number) => fmtWeight(kg, unit)
  const sessions = history.map((w) => workingSets(w, ex.id)).filter((sets) => sets.length)
  if (!sessions.length) return null
  const last = sessions[0]

  if (ex.type === 'distance') {
    const far = last.reduce((a, b) => ((b.metres ?? 0) > (a.metres ?? 0) ? b : a))
    return { kg: null, metres: far.metres, reason: `Same distance, beat ${fmtDuration(far.seconds ?? 0)}` }
  }

  if (ex.type === 'timed') {
    const best = Math.max(...last.map((x) => x.seconds ?? 0))
    return { kg: null, targetSeconds: best + 5, reason: `Best was ${best} s → aim for ${best + 5} s` }
  }
  if (ex.type === 'bodyweight-reps') {
    const best = Math.max(...last.map((x) => x.reps))
    return { kg: null, targetReps: best + 1, reason: `Best was ${best} → aim for ${best + 1}` }
  }

  const kg = Math.max(...last.map((x) => x.kg))
  const top = last.filter((x) => x.kg === kg)
  if (top.every((x) => x.reps >= ex.repMax))
    return { kg: kg + step, targetReps: ex.repMin, reason: `All sets hit ${ex.repMax} last time → +${fmt(step)}` }

  const missed = (sets: typeof last) => sets.some((x) => x.reps < ex.repMin)
  if (sessions.length >= 2 && missed(last) && missed(sessions[1])) {
    const dropped = Math.max(0, Math.floor((kg * 0.95) / step + 1e-9) * step)
    return { kg: dropped, targetReps: ex.repMin, reason: `Under ${ex.repMin} reps two sessions running → ${fmt(dropped)}` }
  }

  const target = Math.min(Math.max(...top.map((x) => x.reps)) + 1, ex.repMax)
  return { kg, targetReps: target, reason: `Same weight, aim for ${target} reps` }
}

/**
 * Live adjustment during a workout: the aim for the sets after one just done.
 * `done.kg` is the total load (bodyweight included for loaded exercises), as the workout screen holds it.
 */
export function nextAim(ex: Exercise, done: { kg: number | null; reps: number }, unit: WeightUnit, bodyweight: number | null): Aim | null {
  if (ex.type === 'distance') return null
  if (ex.type === 'timed') return { kg: null, reps: done.reps, note: `Aim for ${fmtDuration(done.reps)} again` }
  if (ex.type === 'bodyweight-reps' || done.kg == null) return { kg: null, reps: done.reps, note: `Aim for ${done.reps} again` }
  const step = unit === 'lb' ? 5 * LB : ex.incrementKg
  const floor = ex.addBodyweight && bodyweight != null ? bodyweight : 0
  const added = done.kg - floor
  const round = (kg: number) => Number(kg.toFixed(6))
  if (done.reps < ex.repMin) {
    const less = Math.max(0, Math.min(Math.floor((added * 0.95) / step + 1e-9) * step, added - step))
    const kg = round(floor + less)
    return { kg, reps: ex.repMin, note: `Got ${done.reps}, under ${ex.repMin} → ${fmtWeight(kg, unit)}` }
  }
  if (done.reps > ex.repMax) return { kg: round(done.kg + step), reps: ex.repMin, note: `Did ${done.reps}, over ${ex.repMax} → +${fmtWeight(step, unit)}` }
  return { kg: done.kg, reps: done.reps, note: `Same weight, aim for ${done.reps}` }
}
