import { describe, expect, test } from 'vitest'
import { achievements, milestonesFor, trophyFor, workoutReview } from './achievements'
import type { RankTable } from './rank'
import { app, exercise, s, wo } from './fixtures'

const T = '2026-12-07'

describe('trophyFor', () => {
  test('beat 50% is bronze, 70% silver, 90% gold', () => {
    expect(trophyFor(49.9)).toBeNull()
    expect(trophyFor(50)).toBe('bronze')
    expect(trophyFor(70)).toBe('silver')
    expect(trophyFor(89.9)).toBe('silver')
    expect(trophyFor(90)).toBe('gold')
  })
})

describe('milestonesFor', () => {
  test('counts the weight on the bar for any reps, not an estimated max', () => {
    const d = app([wo('2026-12-01', [s('bench-press', 95, 10)]), wo('2026-12-03', [s('bench-press', 100, 1)])])
    const two = milestonesFor(d, exercise('bench-press'), d.workouts).find((m) => m.id === 'bench-press-100')!
    expect(two.reached).toBe(true)
    const before = milestonesFor(d, exercise('bench-press'), d.workouts.slice(0, 1)).find((m) => m.id === 'bench-press-100')!
    expect(before.reached).toBe(false) // 95 × 10 estimates over 100 but was never on the bar
    expect(before.best).toBe(95)
  })
  test('bodyweight ratios use the bodyweight on the day', () => {
    const d = app([wo('2026-12-01', [s('bench-press', 80, 3)])]) // fixture bodyweight 80 kg
    expect(milestonesFor(d, exercise('bench-press'), d.workouts).find((m) => m.id === 'bench-press-1xbw')!.reached).toBe(true)
  })
  test('bodyweight ratio milestones stay locked without a bodyweight', () => {
    const d = app([wo('2026-12-01', [s('bench-press', 200, 1)])], null)
    expect(milestonesFor(d, exercise('bench-press'), d.workouts).find((m) => m.id === 'bench-press-1xbw')!.reached).toBe(false)
  })
  test('pull-ups count reps in one set, push-ups reps, plank seconds; warm-ups never count', () => {
    const d = app([wo('2026-12-01', [s('pull-up', 0, 10), s('push-up', 0, 50, { warmup: true }), s('plank', 0, 0, { seconds: 60 })])])
    const hit = (id: string, m: string) => milestonesFor(d, exercise(id), d.workouts).find((x) => x.id === m)!.reached
    expect(hit('pull-up', 'pull-up-10')).toBe(true)
    expect(hit('pull-up', 'pull-up-20')).toBe(false)
    expect(hit('push-up', 'push-up-50')).toBe(false)
    expect(hit('plank', 'plank-60')).toBe(true)
  })
})

describe('achievements', () => {
  test('everything starts locked, with the way to unlock it', () => {
    const list = achievements(app([]), T, [])
    expect(list.length).toBeGreaterThan(20)
    expect(list.every((a) => !a.earned && a.how.length > 0)).toBe(true)
  })
  test('milestones only appear for exercises with a logged set', () => {
    const list = achievements(app([wo('2026-12-01', [s('squat', 60, 5)])]), T, [])
    expect(list.some((a) => a.id === 'milestone:squat-60' && a.earned)).toBe(true)
    expect(list.some((a) => a.id.startsWith('milestone:bench-press'))).toBe(false)
    expect(list.find((a) => a.id === 'first-set:squat')!.earned).toBe(true)
    expect(list.find((a) => a.id === 'first-set:bench-press')!.earned).toBe(false)
  })
  test('workout counts, personal bests and levels unlock', () => {
    const d = app([wo('2026-11-02', [s('squat', 100, 8)]), wo('2026-11-10', [s('squat', 110, 8)])])
    const get = (id: string) => achievements(d, T, []).find((a) => a.id === id)!
    expect(get('workouts-1').earned).toBe(true)
    expect(get('workouts-10').earned).toBe(false)
    expect(get('workouts-10').progress).toBeCloseTo(0.2)
    expect(get('prs-1').earned).toBe(true)
  })
  test('trophies come from the best ranking ever reached', () => {
    const table: RankTable = { id: 't', exerciseId: 'plank', kind: 'percentile', sex: 'male', population: 'adults',
      source: { citation: 'test', year: 2026 }, points: [[0, 0], [100, 100]] }
    const d = app([wo('2026-11-02', [s('plank', 0, 0, { seconds: 75 })]), wo('2026-11-10', [s('plank', 0, 0, { seconds: 40 })])])
    const get = (id: string) => achievements(d, T, [table]).find((a) => a.id === id)!
    expect(get('trophy-bronze').earned).toBe(true)
    expect(get('trophy-silver').earned).toBe(true)
    expect(get('trophy-gold').earned).toBe(false)
  })
})

describe('workoutReview', () => {
  test('lists PRs against earlier days, milestones first broken today, and ones within 5%', () => {
    const d = app([
      wo('2026-11-02', [s('squat', 130, 5), s('bench-press', 50, 5)]),
      wo('2026-12-07', [s('squat', 140, 3), s('bench-press', 96, 1), s('deadlift', 100, 5)]),
    ])
    const r = workoutReview(d, '2026-12-07')
    expect(r.prs.map((p) => p.exercise.id).sort()).toEqual(['bench-press', 'squat']) // deadlift's first session is not a PR
    expect(r.broken.map((m) => m.id)).toEqual(expect.arrayContaining(['squat-140', 'bench-press-60', 'deadlift-100']))
    expect(r.broken.map((m) => m.id)).not.toContain('squat-60') // already had it
    expect(r.nearly.map((m) => m.id)).toEqual(['bench-press-100']) // 96 is within 5% of 100
  })
  test('a day with no workout reviews as empty', () =>
    expect(workoutReview(app([]), T)).toEqual({ prs: [], broken: [], nearly: [], sets: 0 }))
})

describe('pound users', () => {
  test('plate milestones use 45 lb plates', () => {
    const lb = { ...app([]).profile!, unit: 'lb' as const }
    const d = { ...app([wo('2026-12-01', [s('bench-press', 225 * 0.45359237, 1)])]), profile: lb }
    const ms = milestonesFor(d, exercise('bench-press'), d.workouts)
    expect(ms.map((m) => m.label).slice(0, 3)).toEqual(['135 lb · 1 plate', '225 lb · 2 plates', '315 lb · 3 plates'])
    expect(ms[1].reached).toBe(true)
  })
})
