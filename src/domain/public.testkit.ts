import { computeXp, levelFor } from './xp'
import { sessionMetric } from './strength'
import { dayNumber } from './predict'
import { rankAll } from '../screens/rankings'
import type { AppData } from './types'

/** The derived values `publicStats` needs, computed the way the store does, for tests. */
export function derivedFor(data: AppData, today = '2026-12-08') {
  const xp = computeXp(data, today)
  const metrics = new Map<string, { value: number }[]>()
  for (const ex of data.exercises) {
    const pts = data.workouts.flatMap((w) => { const v = sessionMetric(w, ex, data.profile); return v == null ? [] : [{ day: dayNumber(w.date), value: v }] })
    if (pts.length) metrics.set(ex.id, pts.sort((a, b) => a.day - b.day))
  }
  return [{ level: levelFor(xp.total), xp }, rankAll(data, metrics, today)] as const
}
