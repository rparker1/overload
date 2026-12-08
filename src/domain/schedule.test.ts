import { expect, test } from 'vitest'
import { app, exercise, s, wo } from './fixtures'
import { elapsed, lastTopSet, planFor, startSession, tickToWorkSet, weekday } from './schedule'
import type { Plan, Routine } from './types'

const push: Routine = { id: 'r1', name: 'Push', items: [{ exerciseId: 'bench-press', sets: 3, kg: 60, reps: 8 }], repeat: [1, 4] }

test('weekday counts Monday as 1 and Sunday as 7', () => {
  expect(weekday('2026-12-07')).toBe(1)
  expect(weekday('2026-12-13')).toBe(7)
})

test('a repeating routine is planned on its weekdays only', () => {
  expect(planFor('2026-12-10', [], [push])).toMatchObject({ name: 'Push', routineId: 'r1', items: push.items })
  expect(planFor('2026-12-08', [], [push])).toBeNull()
})

test('a one-off plan beats the repeating routine, and an empty one makes a rest day', () => {
  const legs: Plan = { date: '2026-12-10', name: 'Legs', items: [{ exerciseId: 'squat', sets: 4 }] }
  expect(planFor('2026-12-10', [legs], [push])?.name).toBe('Legs')
  expect(planFor('2026-12-10', [{ date: '2026-12-10', name: '', items: [] }], [push])?.items).toEqual([])
})

test('starting a session uses the plan, then the suggestion, then nothing', () => {
  const d = app([wo('2026-12-01', [s('squat', 100, 12), s('squat', 100, 12)])])
  const session = startSession({ date: '2026-12-07', name: 'Mix', items: [
    { exerciseId: 'bench-press', sets: 2, kg: 60, reps: 8 },
    { exerciseId: 'squat', sets: 1 },
    { exerciseId: 'deadlift', sets: 1 },
  ] }, d, 1000)
  expect(session.items.map((i) => i.sets.map(({ kg, reps, done }) => ({ kg, reps, done })))).toEqual([
    [{ kg: 60, reps: 8, done: false }, { kg: 60, reps: 8, done: false }],
    [{ kg: 102.5, reps: 8, done: false }], // all sets hit 12 last time → +2.5 kg, back to the bottom of the range
    [{ kg: null, reps: null, done: false }],
  ])
  expect(session).toMatchObject({ date: '2026-12-07', name: 'Mix', startedAt: 1000, elapsedMs: 0, runningSince: 1000 })
})

test('pull-ups start at total weight: bodyweight plus the suggested added weight', () => {
  const d = app([wo('2026-12-01', [s('pull-up', 5, 12)])]) // fixture bodyweight 80 kg
  const session = startSession({ date: '2026-12-07', name: '', items: [{ exerciseId: 'pull-up', sets: 1 }] }, d, 0)
  expect(session.items[0].sets[0].kg).toBe(87.5)
})

test('elapsed time adds the running stretch, and stops while paused', () => {
  const running = { date: '', name: '', items: [], startedAt: 0, elapsedMs: 5000, runningSince: 10_000 }
  expect(elapsed(running, 12_000)).toBe(7000)
  expect(elapsed({ ...running, runningSince: null }, 99_000)).toBe(5000)
})

test('added weight is rounded to the plate step, so friends cannot read bodyweight back from it', () => {
  const step = exercise('pull-up').incrementKg
  expect(tickToWorkSet({ id: 'r', kg: 100, reps: 8, warmup: false, done: false }, exercise('pull-up'), 87.3)?.kg).toBe(Math.round(12.7 / step) * step)
  expect(tickToWorkSet({ id: 's', kg: 88, reps: 8, warmup: false, done: false }, exercise('pull-up'), 87.3)?.kg).toBe(0)
})

test('a ticked set becomes a work set, with pull-up weight stored as the added part', () => {
  expect(tickToWorkSet({ id: 'a', kg: 90, reps: 6, warmup: false, done: false }, exercise('pull-up'), 80))
    .toEqual({ id: 'a', exerciseId: 'pull-up', kg: 10, reps: 6, done: true, warmup: false })
  expect(tickToWorkSet({ id: 'b', kg: 70, reps: 6, warmup: false, done: false }, exercise('pull-up'), 80)).toBeNull()
  expect(tickToWorkSet({ id: 'c', kg: null, reps: 6, warmup: false, done: false }, exercise('squat'), 80)).toBeNull()
  expect(tickToWorkSet({ id: 'd', kg: null, reps: 45, warmup: false, done: false }, exercise('plank'), 80))
    .toEqual({ id: 'd', exerciseId: 'plank', kg: 0, reps: 0, seconds: 45, done: true, warmup: false })
})

test('the last top set is the heaviest working set of the latest earlier session', () => {
  const d = app([wo('2026-11-20', [s('squat', 120, 3)]), wo('2026-12-01', [s('squat', 90, 10), s('squat', 100, 8), s('squat', 140, 1, { warmup: true })])])
  expect(lastTopSet(exercise('squat'), d.workouts, '2026-12-07')).toMatchObject({ kg: 100, reps: 8 })
  expect(lastTopSet(exercise('squat'), d.workouts, '2026-11-20')).toBeNull()
})
