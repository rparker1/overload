import { expect, test } from 'vitest'
import { app, profile, s, wo } from './fixtures'
import { publicStats } from './public'
import { derivedFor } from './public.testkit'
import type { Exercise } from './types'

const pullUp: Exercise = { id: 'pull-up-x', name: 'Weighted pull-up', type: 'weighted', addBodyweight: true, repMin: 5, repMax: 12, incrementKg: 2.5 }
const plank: Exercise = { id: 'plank-x', name: 'Plank', type: 'timed', repMin: 0, repMax: 0, incrementKg: 0 }
const heavy = { ...profile, bodyweights: [{ date: '2026-01-01', kg: 87.3 }], measurements: [{ date: '2026-01-01', key: 'waist' as const, value: 91 }] }

function build() {
  const data = app([
    wo('2026-12-01', [s('squat', 140, 5), s('pull-up-x', 20, 8), s('pull-up-x', 25, 3), s('plank-x', 0, 0, { seconds: 95 })]),
    wo('2026-12-03', [s('squat', 150, 3, { done: false })]),
  ], heavy)
  data.exercises = [...data.exercises, pullUp, plank]
  return publicStats(data, ...derivedFor(data))
}

test('a loaded bodyweight lift publishes the added weight only', () => {
  expect(build().prs['pull-up-x']).toEqual({ name: 'Weighted pull-up', kind: 'added', value: 25, reps: 3, date: '2026-12-01' })
})

test('other lifts publish their best: e1RM for barbell lifts, time for timed', () => {
  const st = build()
  expect(st.prs.squat).toMatchObject({ kind: 'e1rm', date: '2026-12-01' })
  expect(st.prs.squat.value).toBeCloseTo(163.3, 0)
  expect(st.prs['plank-x']).toMatchObject({ kind: 'seconds', value: 95 })
})

test('sets not ticked off and exercises never done publish nothing', () => {
  const st = build()
  expect(st.prs.squat.value).toBeLessThan(170)
  expect(st.prs.deadlift).toBeUndefined()
})

test('ranks carry only the result, never the table, weight class or bodyweight', () => {
  const st = build()
  const json = JSON.stringify(st)
  for (const word of ['table', 'bodyweight', 'dob', 'measurements', 'waist', '87.3', '1990']) expect(json).not.toContain(word)
  expect(Object.values(st.ranks).every((r) => ['percentile', 'band'].includes(r.status))).toBe(true)
  expect(st.level).toBeGreaterThanOrEqual(1)
  expect(st.xp).toBeGreaterThan(0)
})
