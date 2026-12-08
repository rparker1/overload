import { expect, test } from 'vitest'
import { READY_MS, pauseSession, resumeSession, startTimer, timerDone, timerSeconds } from './timer'
import type { Session } from './types'

test('the first 3 seconds are the get-ready and do not count', () => {
  const t = startTimer('a', 60, 0)
  expect(READY_MS).toBe(3000)
  expect(timerSeconds(t, 2_999)).toBe(0)
  expect(timerSeconds(t, 4_000)).toBe(1)
  expect(timerSeconds(t, 63_000)).toBe(60)
})
test('done once the target is reached; never without a target', () => {
  expect(timerDone(startTimer('a', 60, 0), 62_999)).toBe(false)
  expect(timerDone(startTimer('a', 60, 0), 63_000)).toBe(true)
  expect(timerDone(startTimer('a', null, 0), 10_000_000)).toBe(false)
})
test('pausing the workout pauses its timer, resuming carries on', () => {
  const s: Session = { date: '2026-12-07', name: '', startedAt: 0, elapsedMs: 0, runningSince: 0, items: [], timer: startTimer('a', 60, 0) }
  const paused = pauseSession(s, 13_000)
  expect(paused.runningSince).toBeNull()
  expect(timerSeconds(paused.timer!, 500_000)).toBe(10)
  const resumed = resumeSession(paused, 500_000)
  expect(timerSeconds(resumed.timer!, 505_000)).toBe(15)
  expect(resumed.runningSince).toBe(500_000)
})
