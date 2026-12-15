import { totalToAdded } from './body'
import { roundAdded } from './strength'
import { bodyweightOn, workingSets } from './strength'
import { suggestNext } from './suggest'
import { unitOf } from './units'
import type { AppData, Exercise, Plan, PlanItem, Routine, Session, SessionSet, WorkSet, Workout } from './types'

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const weekday = (date: string) => ((new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** What's planned on `date`: a one-off plan, else the first routine repeating on that weekday. */
export function planFor(date: string, plans: Plan[], routines: Routine[]): Plan | null {
  const own = plans.find((p) => p.date === date)
  if (own) return own
  const r = routines.find((x) => x.repeat.includes(weekday(date)))
  return r ? { date, name: r.name, items: r.items, routineId: r.id } : null
}

const newSetId = () => crypto.randomUUID()

/** Starting values for one set: the plan's, else "Suggested today", else blank. */
export function firstSet(item: PlanItem, ex: Exercise, d: AppData, date: string): SessionSet {
  const history = d.workouts.filter((w) => w.date < date).sort((a, b) => b.date.localeCompare(a.date))
  const sug = suggestNext(ex, history, unitOf(d.profile))
  const bw = ex.addBodyweight ? bodyweightOn(d.profile, date) : null
  const sugKg = sug?.kg != null ? Number(((bw ?? 0) + sug.kg).toFixed(6)) : bw
  const kg = ex.type === 'weighted' ? item.kg ?? sugKg ?? null : null
  const reps = item.reps ?? sug?.targetReps ?? sug?.targetSeconds ?? null
  return {
    id: newSetId(),
    kg,
    reps,
    ...(ex.type === 'distance' ? { metres: item.metres ?? sug?.metres ?? null } : {}),
    warmup: false,
    done: false,
    ...(sug ? { aim: { kg, reps, note: sug.reason } } : {}),
  }
}

export function startSession(plan: { date: string; name: string; items: PlanItem[]; routineId?: string }, d: AppData, now: number): Session {
  const items = plan.items.flatMap((it) => {
    const ex = d.exercises.find((e) => e.id === it.exerciseId)
    if (!ex) return []
    const first = firstSet(it, ex, d, plan.date)
    return [{ exerciseId: ex.id, sets: Array.from({ length: Math.max(1, it.sets) }, (_, i) => (i ? { ...first, id: newSetId() } : first)) }]
  })
  return { date: plan.date, name: plan.name, startedAt: now, elapsedMs: 0, runningSince: now, items, ...(plan.routineId ? { routineId: plan.routineId } : {}) }
}

export const elapsed = (s: Session, now: number) => s.elapsedMs + (s.runningSince != null ? now - s.runningSince : 0)

/** The work set to save when a set is ticked; null when its values aren't loggable. */
export function tickToWorkSet(set: SessionSet, ex: Exercise, bodyweight: number | null): WorkSet | null {
  const r = set.reps
  if (r == null || !Number.isInteger(r) || r < 1 || r > (ex.type === 'distance' ? 86_400 : ex.type === 'timed' ? 3600 : 200)) return null
  const base = { id: set.id, exerciseId: ex.id, done: true, warmup: set.warmup }
  if (ex.type === 'distance') return set.metres != null && set.metres > 0 && set.metres <= 1_000_000 ? { ...base, kg: 0, reps: 0, seconds: r, metres: set.metres } : null
  if (ex.type === 'timed') return { ...base, kg: 0, reps: 0, seconds: r }
  if (ex.type === 'bodyweight-reps') return { ...base, kg: 0, reps: r }
  if (set.kg == null || !(set.kg >= 0 && set.kg <= 1000)) return null
  const added = ex.addBodyweight && bodyweight != null ? totalToAdded(set.kg, bodyweight) : null
  const kg = ex.addBodyweight && bodyweight != null ? (added == null ? null : roundAdded(added, ex)) : set.kg
  return kg == null ? null : { ...base, kg, reps: r }
}

/** Heaviest working set (then most reps) of the latest session before `before`. */
export function lastTopSet(ex: Exercise, workouts: Workout[], before: string): (WorkSet & { date: string }) | null {
  const last = workouts.filter((w) => w.date < before && workingSets(w, ex.id).length).sort((a, b) => b.date.localeCompare(a.date))[0]
  if (!last) return null
  const top = [...workingSets(last, ex.id)].sort((a, b) => b.kg - a.kg || (b.metres ?? 0) - (a.metres ?? 0) || b.reps - a.reps || (b.seconds ?? 0) - (a.seconds ?? 0))[0]
  return { ...top, date: last.date }
}
