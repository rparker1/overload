import { workingSets } from './strength'
import type { Exercise, WeightUnit, Workout } from './types'
import { LB, fmtWeight } from './units'

export interface Suggestion { kg: number | null; targetReps?: number; targetSeconds?: number; reason: string }


/** Double progression. `history` is newest first. */
export function suggestNext(ex: Exercise, history: Workout[], unit: WeightUnit = 'kg'): Suggestion | null {
  const step = unit === 'lb' ? 5 * LB : ex.incrementKg // pound users load 5 lb at a time
  const fmt = (kg: number) => fmtWeight(kg, unit)
  const sessions = history.map((w) => workingSets(w, ex.id)).filter((sets) => sets.length)
  if (!sessions.length || ex.type === 'distance') return null
  const last = sessions[0]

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
