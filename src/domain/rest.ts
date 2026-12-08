import type { Exercise } from './types'

const BIG_LIFTS = new Set(['squat', 'bench-press', 'deadlift', 'overhead-press'])

/** Seconds to rest after a working set: the user's choice, else by kind of exercise. 0 = no rest timer. */
export function restFor(ex: Exercise): number {
  if (ex.restSeconds != null) return ex.restSeconds
  if (ex.type === 'distance') return 0
  if (ex.type !== 'weighted') return 60
  if (BIG_LIFTS.has(ex.id)) return 180
  if (ex.equipment === 'machine' || ex.equipment === 'cable' || ex.muscle === 'biceps' || ex.muscle === 'triceps' || ex.muscle === 'calves') return 90
  return 120
}
