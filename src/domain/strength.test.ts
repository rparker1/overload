import { describe, expect, test } from 'vitest'
import { bodyweightOn, e1rm, roundTo, sessionMetric } from './strength'
import type { Exercise, Profile, Workout } from './types'

const bench: Exercise = { id: 'bench-press', name: 'Bench press', type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5 }
const pullup: Exercise = { id: 'pull-up', name: 'Pull-up', type: 'weighted', addBodyweight: true, repMin: 5, repMax: 12, incrementKg: 2.5 }
const pushup: Exercise = { id: 'push-up', name: 'Push-up', type: 'bodyweight-reps', repMin: 0, repMax: 0, incrementKg: 0 }
const plank: Exercise = { id: 'plank', name: 'Plank', type: 'timed', repMin: 0, repMax: 0, incrementKg: 0 }
const profile: Profile = { sex: 'male', dob: '1990-01-01', weeklyTarget: 3, bodyweights: [{ date: '2026-01-01', kg: 82 }, { date: '2026-06-01', kg: 80 }] }

const set = (exerciseId: string, kg: number, reps: number, extra: Partial<Workout['sets'][number]> = {}) =>
  ({ id: Math.random().toString(36), exerciseId, kg, reps, done: true, warmup: false, ...extra })

describe('e1rm', () => {
  test('Epley for 100 kg × 5', () => expect(e1rm(100, 5)).toBeCloseTo(116.667, 2))
  test('a single is the weight itself', () => expect(e1rm(100, 1)).toBe(100))
  test('above 12 reps is excluded', () => expect(e1rm(100, 13)).toBeNull())
  test('zero reps is excluded', () => expect(e1rm(100, 0)).toBeNull())
  test('12 reps is included', () => expect(e1rm(60, 12)).toBeCloseTo(84, 5))
})

describe('bodyweightOn', () => {
  test('latest entry on or before the date', () => expect(bodyweightOn(profile, '2026-07-01')).toBe(80))
  test('earlier date uses the entry before it', () => expect(bodyweightOn(profile, '2026-03-01')).toBe(82))
  test('before any entry falls back to the earliest', () => expect(bodyweightOn(profile, '2025-01-01')).toBe(82))
  test('no profile gives null', () => expect(bodyweightOn(null, '2026-01-01')).toBeNull())
})

describe('sessionMetric', () => {
  test('ignores warm-up and undone sets', () => {
    const w: Workout = { id: 'w', date: '2026-07-01', sets: [
      set('bench-press', 140, 3, { warmup: true }),
      set('bench-press', 120, 3, { done: false }),
      set('bench-press', 100, 5),
    ] }
    expect(sessionMetric(w, bench, profile)).toBeCloseTo(e1rm(100, 5)!, 5)
  })
  test('pull-up load is bodyweight plus added weight', () => {
    const w: Workout = { id: 'w', date: '2026-07-01', sets: [set('pull-up', 10, 5)] }
    expect(sessionMetric(w, pullup, profile)).toBeCloseTo(e1rm(90, 5)!, 5)
  })
  test('sessionMetric without bodyweight returns null for addBodyweight exercise', () => {
    const w: Workout = { id: 'w', date: '2026-07-01', sets: [set('pull-up', 10, 5)] }
    expect(sessionMetric(w, pullup, null)).toBeNull()
  })
  test('push-ups use best reps', () => {
    const w: Workout = { id: 'w', date: '2026-07-01', sets: [set('push-up', 0, 30), set('push-up', 0, 22)] }
    expect(sessionMetric(w, pushup, null)).toBe(30)
  })
  test('plank uses best seconds', () => {
    const w: Workout = { id: 'w', date: '2026-07-01', sets: [set('plank', 0, 0, { seconds: 75 }), set('plank', 0, 0, { seconds: 60 })] }
    expect(sessionMetric(w, plank, null)).toBe(75)
  })
  test('no working sets gives null', () => {
    const w: Workout = { id: 'w', date: '2026-07-01', sets: [] }
    expect(sessionMetric(w, bench, profile)).toBeNull()
  })
})

describe('roundTo', () => {
  test('nearest 0.5', () => expect(roundTo(116.67, 0.5)).toBe(116.5))
  test('nearest 2.5', () => expect(roundTo(81.4, 2.5)).toBe(82.5))
})
