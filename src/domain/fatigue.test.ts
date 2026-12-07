import { expect, test } from 'vitest'
import guides from '../data/guides.json'
import type { Guide } from '../data/guides'
import { app, s, wo } from './fixtures'
import { BASE_COLOUR, fatigue, heat, HALF_LIFE_DAYS } from './fatigue'

const G = guides as Guide[]
const T = '2026-12-07'

test('a working set counts fully for primary muscles and half for secondary', () => {
  const f = fatigue(app([wo(T, [s('bench-press', 100, 8)])]), G, T)
  expect(f.get('chest')).toBe(1)
  expect(f.get('triceps')).toBe(0.5)
  expect(f.get('front-deltoids')).toBe(0.5)
  expect(f.has('quadriceps')).toBe(false)
})

test('fatigue halves every HALF_LIFE_DAYS and ignores warm-ups and sessions over a week old', () => {
  const d = (n: number) => new Date(Date.parse(T) - n * 864e5).toISOString().slice(0, 10)
  const f = fatigue(app([
    wo(d(HALF_LIFE_DAYS), [s('squat', 100, 8), s('squat', 60, 8, { warmup: true })]),
    wo(d(8), [s('bench-press', 100, 8)]),
  ]), G, T)
  expect(f.get('quadriceps')).toBeCloseTo(0.5)
  expect(f.has('chest')).toBe(false)
})

test('seeded lifts without a guide still map to muscles', () => {
  const f = fatigue(app([wo(T, [s('overhead-press', 50, 8), s('plank', 0, 0, { seconds: 60 })])]), G, T)
  expect(f.get('front-deltoids')).toBe(1)
  expect(f.get('abs')).toBe(1)
})

test('soleus and other two-sided muscles light both sides', () => {
  const f = fatigue(app([wo(T, [s('deadlift', 140, 5)])]), G, T)
  expect([f.get('lower-back'), f.get('left-soleus'), f.get('right-soleus'), f.get('calves')]).toEqual([1, 0.5, 0.5, 0.5])
})

test('heat goes from the resting colour to red as fatigue rises', () => {
  expect(heat(0)).toBe(BASE_COLOUR)
  expect(heat(0.1)).not.toBe(heat(10))
  expect(heat(10)).toBe(heat(100)) // capped
})

test('squat and deadlift count fully for the glutes, which the guide data leaves out', () => {
  const f = fatigue(app([wo(T, [s('squat', 100, 8), s('deadlift', 140, 5)])]), G, T)
  expect(f.get('gluteal')).toBe(2)
})
