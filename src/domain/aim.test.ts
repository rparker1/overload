import { expect, test } from 'vitest'
import { CATALOGUE } from '../data/catalogue'
import { exercise, s, wo } from './fixtures'
import { nextAim, suggestNext } from './suggest'

const bench = exercise('bench-press') // 8–12 reps, 2.5 kg steps

test('falling under the rep range drops the next set about 5%', () => {
  expect(nextAim(bench, { kg: 80, reps: 6 }, 'kg', null)).toEqual({ kg: 75, reps: 8, note: 'Too heavy, drop to 75 kg' })
})

test('going over the rep range adds a step', () => {
  expect(nextAim(bench, { kg: 80, reps: 14 }, 'kg', null)).toEqual({ kg: 82.5, reps: 8, note: 'Too light, add 2.5 kg' })
})

test('inside the range the next set holds the weight and matches the reps', () => {
  expect(nextAim(bench, { kg: 80, reps: 10 }, 'kg', null)).toEqual({ kg: 80, reps: 10, note: 'Same again' })
})

test('the lighter weight rounds to the nearest step', () => {
  expect(nextAim(bench, { kg: 102.5, reps: 5 }, 'kg', null)).toMatchObject({ kg: 97.5 })
})

test('a loaded exercise never drops below bodyweight', () => {
  expect(nextAim(exercise('pull-up'), { kg: 82.5, reps: 3 }, 'kg', 80)).toMatchObject({ kg: 80, reps: 5 })
})

test('reps-only and time sets aim to match the last one', () => {
  expect(nextAim(exercise('push-up'), { kg: null, reps: 18 }, 'kg', null)).toEqual({ kg: null, reps: 18, note: 'Same again' })
  expect(nextAim(exercise('plank'), { kg: null, reps: 75 }, 'kg', null)).toEqual({ kg: null, reps: 75, note: 'Same again' })
})

test('a run suggests the same distance and a time to beat', () => {
  const run = CATALOGUE.find((e) => e.id === 'treadmill-run')!
  const r = suggestNext(run, [wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 5000, seconds: 1510 })])])!
  expect(r).toMatchObject({ metres: 5000, reason: 'Beat 25:10' })
})

test('suggestions at the start of a workout use plain wording', () => {
  const why = (id: string, sets: ReturnType<typeof s>[], more: ReturnType<typeof wo>[] = []) => suggestNext(exercise(id), [wo('2026-12-05', sets), ...more])!.reason
  expect(why('bench-press', [s('bench-press', 80, 12), s('bench-press', 80, 12)])).toBe('Add 2.5 kg')
  expect(why('bench-press', [s('bench-press', 80, 7)], [wo('2026-12-01', [s('bench-press', 80, 6)])])).toBe('Drop to 75 kg')
  expect(why('bench-press', [s('bench-press', 80, 9)])).toBe('Same weight, 10 reps')
  expect(why('push-up', [s('push-up', 0, 20)])).toBe('Try 21')
  expect(why('plank', [s('plank', 0, 0, { seconds: 60 })])).toBe('Try 1:05')
})
