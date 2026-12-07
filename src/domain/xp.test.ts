import { describe, expect, test } from 'vitest'
import { computeXp, isoWeekStart, levelFor, weeklyChallenges } from './xp'
import { app, s, wo } from './fixtures'

describe('isoWeekStart', () => {
  test('Monday stays', () => expect(isoWeekStart('2026-12-07')).toBe('2026-12-07'))
  test('Sunday goes back six days', () => expect(isoWeekStart('2026-12-13')).toBe('2026-12-07'))
})

describe('levelFor', () => {
  test('0 XP is level 1', () => expect(levelFor(0)).toEqual({ level: 1, into: 0, needed: 100 }))
  test('100 XP is level 2', () => expect(levelFor(100).level).toBe(2))
  test('283 XP is level 3', () => expect(levelFor(283).level).toBe(3))
  test('282 XP is still level 2', () => expect(levelFor(282)).toEqual({ level: 2, into: 182, needed: 183 }))
})

describe('computeXp', () => {
  test('sets and workout, warm-ups earn nothing', () => {
    const d = app([wo('2026-12-01', [s('squat', 100, 8), s('squat', 100, 8), s('squat', 100, 8), s('squat', 60, 10, { warmup: true })])])
    expect(computeXp(d, '2026-12-07').total).toBe(55)
  })
  test('beating the first session earns one PR', () => {
    const d = app([
      wo('2026-11-02', [s('squat', 100, 8)]),
      wo('2026-11-10', [s('squat', 105, 8), s('squat', 110, 8)]),
    ])
    const ev = computeXp(d, '2026-12-07').events
    expect(ev.filter((e) => e.kind === 'pr')).toHaveLength(1)
  })
  test('first session of an exercise is not a PR', () =>
    expect(computeXp(app([wo('2026-12-01', [s('squat', 100, 8)])]), '2026-12-07').events.some((e) => e.kind === 'pr')).toBe(false))
  test('two workouts in one ISO week earn the streak bonus', () => {
    const d = app([wo('2026-12-01', [s('squat', 100, 8)]), wo('2026-12-03', [s('squat', 100, 8)])])
    const ev = computeXp(d, '2026-12-07').events
    expect(ev.filter((e) => e.kind === 'streak').map((e) => e.xp)).toEqual([100])
    expect(computeXp(d, '2026-12-07').total).toBe(2 * 35 + 100)
  })
  test('xp is derived: removing a workout removes exactly its XP', () => {
    const a = wo('2026-11-02', [s('squat', 100, 8)])
    const b = wo('2026-11-20', [s('bench-press', 60, 8), s('bench-press', 60, 8)])
    expect(computeXp(app([a, b]), '2026-12-07').total - computeXp(app([a]), '2026-12-07').total).toBe(45)
  })
  test('completed challenge adds its XP', () => {
    const d = app([wo('2026-12-01', [s('squat', 100, 8)]), wo('2026-12-02', [s('squat', 100, 8)]), wo('2026-12-03', [s('squat', 100, 8)])])
    expect(computeXp(d, '2026-12-07').events.filter((e) => e.kind === 'challenge').map((e) => e.xp)).toEqual([100])
  })
})

describe('weeklyChallenges', () => {
  test('volume challenge compares with last week', () => {
    const d = app([wo('2026-11-24', [s('squat', 100, 10)]), wo('2026-12-01', [s('squat', 100, 6)])])
    const v = weeklyChallenges(d, '2026-11-30').find((c) => c.id === 'volume')!
    expect(v.xp).toBe(75)
    expect(v.progress).toBeCloseTo(0.6)
    expect(v.done).toBe(false)
  })
  test('no volume challenge without a previous week', () =>
    expect(weeklyChallenges(app([]), '2026-11-30').map((c) => c.id)).toEqual(['sessions']))
  test('session target follows the profile', () =>
    expect(weeklyChallenges(app([]), '2026-11-30')[0].label).toBe('Train 3 times'))
})
