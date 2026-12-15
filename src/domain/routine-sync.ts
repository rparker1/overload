import type { Exercise, PlanItem, Routine, Session, SessionSet } from './types'

/** One exercise as the session ended: its working sets (ticked or not), and the best ticked one, if any. */
interface Ended { exerciseId: string; sets: number; top: SessionSet | null }

export type RoutineChange =
  | { kind: 'added' | 'removed'; exerciseId: string }
  | { kind: 'sets' | 'kg' | 'reps' | 'metres'; exerciseId: string; from: number; to: number }

const same = (a: number, b: number) => Math.abs(a - b) < 0.01

/** Heaviest set (then most reps) for weights; furthest for distance; most reps or seconds otherwise. */
function best(sets: SessionSet[], ex: Exercise | undefined): SessionSet {
  const score = (x: SessionSet) => (ex?.type === 'weighted' ? [x.kg ?? 0, x.reps ?? 0] : ex?.type === 'distance' ? [x.metres ?? 0, 0] : [x.reps ?? 0, 0])
  return sets.reduce((a, b) => { const [a1, a2] = score(a), [b1, b2] = score(b); return b1 > a1 || (b1 === a1 && b2 > a2) ? b : a })
}

/**
 * The session's shape at the end: every exercise still in it and its working-set count, as planned plus any the user added.
 * Counting the structure rather than the ticks means a set skipped through tiredness isn't read as a change to the routine.
 */
export function endedItems(s: Session, exs: Exercise[]): Ended[] {
  return s.items.flatMap((it) => {
    const working = it.sets.filter((x) => !x.warmup)
    const done = working.filter((x) => x.done)
    return working.length ? [{ exerciseId: it.exerciseId, sets: working.length, top: done.length ? best(done, exs.find((e) => e.id === it.exerciseId)) : null }] : []
  })
}

/** A new routine from a session: the exercises actually done. Weight and reps are left open so each workout fills in the progression suggestion. */
export const routineItems = (s: Session, exs: Exercise[]): PlanItem[] =>
  endedItems(s, exs).filter((d) => d.top).map((d) => ({ exerciseId: d.exerciseId, sets: d.sets }))

/**
 * How the session differs from its routine, and the routine's items if updated to match.
 * Only values the routine pins are compared and carried over: open ones follow the suggestion, so they change every week by design.
 */
export function routineDiff(r: Routine, s: Session, exs: Exercise[]): { items: PlanItem[]; changes: RoutineChange[] } {
  const known = r.items.filter((it) => exs.some((e) => e.id === it.exerciseId)) // a routine item whose exercise is gone never made it into the session
  const ended = endedItems(s, exs)
  const used = new Set<number>()
  const changes: RoutineChange[] = []
  const items = ended.map((d): PlanItem => {
    const i = known.findIndex((it, k) => !used.has(k) && it.exerciseId === d.exerciseId)
    if (i < 0) { changes.push({ kind: 'added', exerciseId: d.exerciseId }); return { exerciseId: d.exerciseId, sets: d.sets } }
    used.add(i)
    const was = known[i]
    const item: PlanItem = { ...was, sets: d.sets }
    if (was.sets !== d.sets) changes.push({ kind: 'sets', exerciseId: d.exerciseId, from: was.sets, to: d.sets })
    for (const k of ['kg', 'reps', 'metres'] as const) {
      const now = d.top?.[k]
      if (was[k] == null || now == null || same(was[k]!, now)) continue
      changes.push({ kind: k, exerciseId: d.exerciseId, from: was[k]!, to: now })
      item[k] = now
    }
    return item
  })
  known.forEach((it, k) => { if (!used.has(k)) changes.push({ kind: 'removed', exerciseId: it.exerciseId }) })
  // items whose exercise no longer exists stay where they were, untouched
  return { items: [...items, ...r.items.filter((it) => !known.includes(it))], changes }
}
