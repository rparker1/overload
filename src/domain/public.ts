import type { Ranked } from '../screens/rankings'
import { e1rm, workingSets } from './strength'
import type { AppData, Exercise, WorkSet } from './types'

export type PublicRank = { name: string } & (
  | { status: 'percentile'; percentile: number; clamp: 'above' | 'below' | null }
  | { status: 'band'; label: string; index: number; count: number })
export type PublicPr = { name: string; kind: 'e1rm' | 'added' | 'reps' | 'seconds' | 'metres'; value: number; reps?: number; date: string }
/** What friends may see. Built on the phone so bodyweight, age and measurements never leave it. */
export interface PublicStats { level: number; xp: number; ranks: Record<string, PublicRank>; prs: Record<string, PublicPr> }

/** One set's comparable value, never including bodyweight. */
function score(ex: Exercise, s: WorkSet): { kind: PublicPr['kind']; value: number; reps?: number } | null {
  if (ex.type === 'bodyweight-reps') return { kind: 'reps', value: s.reps }
  if (ex.type === 'timed') return s.seconds ? { kind: 'seconds', value: s.seconds } : null
  if (ex.type === 'distance') return s.metres ? { kind: 'metres', value: s.metres } : null
  // a loaded bodyweight lift's estimate would include the person's bodyweight, so only the added load goes out
  if (ex.addBodyweight) return { kind: 'added', value: s.kg, reps: s.reps }
  const v = e1rm(s.kg, s.reps)
  return v == null ? null : { kind: 'e1rm', value: Math.round(v * 10) / 10 }
}

export function publicStats(data: AppData, derived: { level: { level: number }; xp: { total: number } }, ranked: Ranked[]): PublicStats {
  const prs: Record<string, PublicPr> = {}
  for (const ex of data.exercises) {
    for (const w of data.workouts) {
      for (const s of workingSets(w, ex.id)) {
        const sc = score(ex, s), best = prs[ex.id]
        if (sc && (!best || sc.value > best.value || (sc.value === best.value && (sc.reps ?? 0) > (best.reps ?? 0))))
          prs[ex.id] = { name: ex.name, ...sc, date: w.date }
      }
    }
  }
  const ranks: Record<string, PublicRank> = {}
  for (const { exercise, result: r } of ranked) {
    if (r.status === 'percentile') ranks[exercise.id] = { name: exercise.name, status: 'percentile', percentile: Math.round(r.percentile * 10) / 10, clamp: r.clamp }
    else if (r.status === 'band') ranks[exercise.id] = { name: exercise.name, status: 'band', label: r.label, index: r.index, count: r.count }
  }
  return { level: derived.level.level, xp: derived.xp.total, ranks, prs }
}
