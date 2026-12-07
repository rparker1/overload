import { describe, expect, test } from 'vitest'
import { suggestNext } from './suggest'
import { exercise, s, wo } from './fixtures'

const bench = exercise('bench-press')

describe('suggestNext', () => {
  test('no history gives null', () => expect(suggestNext(bench, [])).toBeNull())
  test('all sets at the top of the range adds one increment', () => {
    const r = suggestNext(bench, [wo('2026-12-01', [s('bench-press', 80, 12), s('bench-press', 80, 12), s('bench-press', 40, 10, { warmup: true })])])!
    expect(r.kg).toBe(82.5)
    expect(r.reason).toContain('+2.5 kg')
  })
  test('mixed reps keeps the weight and asks for one more rep', () => {
    const r = suggestNext(bench, [wo('2026-12-01', [s('bench-press', 80, 12), s('bench-press', 80, 10)])])!
    expect(r.kg).toBe(80)
    expect(r.targetReps).toBe(12)
  })
  test('target reps never exceed the top of the range', () => {
    const r = suggestNext(bench, [wo('2026-12-01', [s('bench-press', 80, 12), s('bench-press', 80, 9)])])!
    expect(r.targetReps).toBe(12)
  })
  test('missing the bottom of the range two sessions running drops at least 5%', () => {
    const r = suggestNext(bench, [wo('2026-12-03', [s('bench-press', 80, 7)]), wo('2026-12-01', [s('bench-press', 80, 9), s('bench-press', 80, 6)])])!
    expect(r.kg).toBe(75)
  })
  test('one bad session is not enough to drop', () =>
    expect(suggestNext(bench, [wo('2026-12-03', [s('bench-press', 80, 7)]), wo('2026-12-01', [s('bench-press', 80, 10)])])!.kg).toBe(80))
  test('never drops below zero added weight', () => {
    const pull = exercise('pull-up')
    const r = suggestNext(pull, [wo('2026-12-03', [s('pull-up', 0, 3)]), wo('2026-12-01', [s('pull-up', 0, 4)])])!
    expect(r.kg).toBe(0)
  })
  test('pull-ups move to added weight at 12 reps', () =>
    expect(suggestNext(exercise('pull-up'), [wo('2026-12-01', [s('pull-up', 0, 12), s('pull-up', 0, 12)])])!.kg).toBe(2.5))
  test('push-ups target one more rep', () =>
    expect(suggestNext(exercise('push-up'), [wo('2026-12-01', [s('push-up', 0, 20), s('push-up', 0, 15)])])!.targetReps).toBe(21))
  test('plank targets five more seconds', () =>
    expect(suggestNext(exercise('plank'), [wo('2026-12-01', [s('plank', 0, 0, { seconds: 60 })])])!.targetSeconds).toBe(65))
})

test('pound users step up 5 lb', () => {
  const lb = 0.45359237
  const ex = bench
  const w = { id: 'w', date: '2026-12-01', sets: [1, 2, 3].map((i) => ({ id: `s${i}`, exerciseId: ex.id, kg: 135 * lb, reps: ex.repMax, done: true, warmup: false })) }
  expect(suggestNext(ex, [w], 'lb')!.kg! / lb).toBeCloseTo(140, 6)
})
