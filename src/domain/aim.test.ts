import { expect, test } from 'vitest'
import { CATALOGUE } from '../data/catalogue'
import { exercise, s, wo } from './fixtures'
import { nextAim, suggestNext } from './suggest'

const bench = exercise('bench-press') // 8–12 reps, 2.5 kg steps

test('falling under the rep range drops the next set about 5%', () => {
  expect(nextAim(bench, { kg: 80, reps: 6 }, 'kg', null)).toEqual({ kg: 75, reps: 8, note: 'Got 6, under 8 → 75 kg' })
})

test('going over the rep range adds a step', () => {
  expect(nextAim(bench, { kg: 80, reps: 14 }, 'kg', null)).toEqual({ kg: 82.5, reps: 8, note: 'Did 14, over 12 → +2.5 kg' })
})

test('inside the range the next set holds the weight and matches the reps', () => {
  expect(nextAim(bench, { kg: 80, reps: 10 }, 'kg', null)).toEqual({ kg: 80, reps: 10, note: 'Same weight, aim for 10' })
})

test('the lighter weight rounds to the nearest step', () => {
  expect(nextAim(bench, { kg: 102.5, reps: 5 }, 'kg', null)).toMatchObject({ kg: 97.5 })
})

test('a loaded exercise never drops below bodyweight', () => {
  expect(nextAim(exercise('pull-up'), { kg: 82.5, reps: 3 }, 'kg', 80)).toMatchObject({ kg: 80, reps: 5 })
})

test('reps-only and time sets aim to match the last one', () => {
  expect(nextAim(exercise('push-up'), { kg: null, reps: 18 }, 'kg', null)).toEqual({ kg: null, reps: 18, note: 'Aim for 18 again' })
  expect(nextAim(exercise('plank'), { kg: null, reps: 75 }, 'kg', null)).toEqual({ kg: null, reps: 75, note: 'Aim for 1:15 again' })
})

test('a run suggests the same distance and a time to beat', () => {
  const run = CATALOGUE.find((e) => e.id === 'treadmill-run')!
  const r = suggestNext(run, [wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 5000, seconds: 1510 })])])!
  expect(r).toMatchObject({ metres: 5000, reason: 'Same distance, beat 25:10' })
})
