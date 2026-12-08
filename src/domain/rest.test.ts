import { expect, test } from 'vitest'
import { CATALOGUE } from '../data/catalogue'
import { exercise } from './fixtures'
import { restFor } from './rest'
import { addRest, pauseSession, restLeft, resumeSession, startRest } from './timer'
import type { Session } from './types'

const cat = (id: string) => CATALOGUE.find((e) => e.id === id)!

test('rest depends on the exercise: big lifts longest, cardio none', () => {
  expect(restFor(exercise('squat'))).toBe(180)
  expect(restFor(cat('barbell-row'))).toBe(120)
  expect(restFor(cat('lat-pulldown'))).toBe(90)
  expect(restFor(cat('barbell-curl'))).toBe(90)
  expect(restFor(exercise('plank'))).toBe(60)
  expect(restFor(exercise('push-up'))).toBe(60)
  expect(restFor(cat('treadmill-run'))).toBe(0)
})

test('a rest the user chose for an exercise wins', () => {
  expect(restFor({ ...exercise('squat'), restSeconds: 240 })).toBe(240)
  expect(restFor({ ...exercise('plank'), restSeconds: 0 })).toBe(0)
})

test('the rest clock counts down, takes +30 s, and pauses with the workout', () => {
  const r = startRest('s1', 120, 1000)
  expect(restLeft(r, 1000 + 45_000)).toBe(75)
  expect(restLeft(addRest(r, 30), 1000 + 45_000)).toBe(105)
  const s = { date: '2026-12-08', name: '', startedAt: 0, elapsedMs: 0, runningSince: 1000, items: [], rest: r } as Session
  const paused = pauseSession(s, 1000 + 45_000)
  expect(restLeft(paused.rest!, 1000 + 500_000)).toBe(75)
  expect(restLeft(resumeSession(paused, 600_000).rest!, 610_000)).toBe(65)
  expect(restLeft(r, 1000 + 200_000)).toBe(0)
})
