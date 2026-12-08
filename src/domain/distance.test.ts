import { expect, test } from 'vitest'
import { app, s, wo } from './fixtures'
import { firstSet, tickToWorkSet } from './schedule'
import { sessionMetric } from './strength'
import { suggestNext } from './suggest'
import { setLabel } from '../screens/common'
import type { Exercise } from './types'

const run: Exercise = { id: 'treadmill-run', name: 'Treadmill run', type: 'distance', repMin: 0, repMax: 0, incrementKg: 0 }
const set = (metres: number | null, reps: number | null) => ({ id: 'x', kg: null, reps, metres, warmup: false, done: false })

test('a distance set saves metres, and its time as seconds', () => {
  expect(tickToWorkSet(set(5000, 1510), run, null)).toEqual({ id: 'x', exerciseId: 'treadmill-run', done: true, warmup: false, kg: 0, reps: 0, seconds: 1510, metres: 5000 })
})
test('a distance set needs both distance and time', () => {
  expect(tickToWorkSet(set(null, 1510), run, null)).toBeNull()
  expect(tickToWorkSet(set(0, 1510), run, null)).toBeNull()
  expect(tickToWorkSet(set(5000, null), run, null)).toBeNull()
  expect(tickToWorkSet(set(42195, 86_400), run, null)).not.toBeNull()
  expect(tickToWorkSet(set(42195, 86_401), run, null)).toBeNull()
})
test('longest distance is the session metric', () => {
  const w = wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 3000, seconds: 900 }), s('treadmill-run', 0, 0, { metres: 5000, seconds: 1600 })])
  expect(sessionMetric(w, run, null)).toBe(5000)
})
test('no weight suggestion for distance exercises', () => {
  expect(suggestNext(run, [wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 5000, seconds: 1500 })])])?.kg).toBeNull()
})
test('a planned distance starts the set with that distance and no time', () => {
  const d = { ...app([]), exercises: [run] }
  expect(firstSet({ exerciseId: 'treadmill-run', sets: 1, metres: 5000 }, run, d, '2026-12-07')).toMatchObject({ metres: 5000, reps: null, kg: null })
})
test('distance and time labels', () => {
  expect(setLabel(s('treadmill-run', 0, 0, { metres: 5000, seconds: 1510 }), run)).toBe('5.00 km in 25:10 (5:02 /km)')
  expect(setLabel(s('treadmill-run', 0, 0, { metres: 5000, seconds: 1510 }), run, null, 'lb')).toBe('3.11 mi in 25:10 (8:06 /mi)')
  const plank: Exercise = { id: 'plank', name: 'Plank', type: 'timed', repMin: 0, repMax: 0, incrementKg: 0 }
  expect(setLabel(s('plank', 0, 0, { seconds: 90 }), plank)).toBe('1:30')
})
