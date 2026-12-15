import { beforeEach, expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import { todayLocal } from '../state/store'
import App from '../App'
import { fmtTaken, workoutTimes } from './common'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})

test('time taken reads in hours and minutes', () => {
  expect([fmtTaken(20_000), fmtTaken(45 * 60_000), fmtTaken(68 * 60_000), fmtTaken(120 * 60_000)]).toEqual(['under 1 min', '45 min', '1 h 08 min', '2 h 00 min'])
  // older workouts have no times; the date still shows
  expect(workoutTimes({ date: '2026-12-14' })).toEqual({ date: expect.stringMatching(/^Mon,? 14 Dec 2026$/), started: null, finished: null, taken: null })
})

test('finishing saves when the workout started and finished and the time taken, pauses left out, and the review shows them', async () => {
  const start = Date.now() - 80 * 60_000
  // 15 minutes were paused earlier: 65 minutes banked before resuming just now
  await db.saveSession({ date: todayLocal(), name: 'Push', startedAt: start, elapsedMs: 65 * 60_000, runningSince: Date.now(), items: [{ exerciseId: 'bench-press', sets: [{ id: 'x1', kg: 60, reps: 8, warmup: false, done: false }] }] })
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Complete Bench press set 1' }))
  await user.click(screen.getByRole('button', { name: 'Exit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Finish workout' }))
  await user.click(within(await screen.findByRole('dialog', { name: 'Save as a routine?' })).getByRole('button', { name: 'Not now' }))
  const review = await screen.findByRole('dialog', { name: 'Workout review' })
  const times = within(review).getByLabelText('Workout times')
  expect(times).toHaveTextContent('1 h 05 min')
  const w = (await db.loadAll()).workouts[0]
  expect(w.startedAt).toBe(start)
  expect(w.finishedAt! - Date.now()).toBeLessThanOrEqual(0)
  expect(Date.now() - w.finishedAt!).toBeLessThan(10_000)
  expect(Math.round(w.activeMs! / 60_000)).toBe(65)
  expect(times).toHaveTextContent(new Date(start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))
}, 20000)

test("a trained day's panel shows its date, start, finish and time taken", async () => {
  const today = todayLocal()
  const at = (h: number, m: number) => new Date(`${today}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
  await db.saveWorkout({ ...wo(today, [s('squat', 100, 5)]), startedAt: at(18, 2), finishedAt: at(19, 10), activeMs: 61 * 60_000 })
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Workout' }))
  await user.click(await screen.findByRole('button', { name: /, trained$/ }))
  const panel = await screen.findByRole('region', { name: /^Plan for/ })
  const times = within(panel).getByLabelText('Workout times')
  expect(times).toHaveTextContent('18:02')
  expect(times).toHaveTextContent('19:10')
  expect(times).toHaveTextContent('1 h 01 min')
  expect(times).toHaveTextContent(new Date(today + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))
  expect(within(times).queryAllByText('–')).toHaveLength(0)
})
