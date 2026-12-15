import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { CATALOGUE } from '../data/catalogue'
import { profile } from '../domain/fixtures'
import type { Session, SessionSet } from '../domain/types'
import { StoreProvider, todayLocal } from '../state/store'
import { WorkoutMode } from './WorkoutMode'
import App from '../App'

let now = 0
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
  await db.saveExercise(CATALOGUE.find((e) => e.id === 'treadmill-run')!)
  now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
})
afterEach(() => vi.restoreAllMocks())

const set = (reps: number | null, extra: Partial<SessionSet> = {}): SessionSet => ({ id: 's1', kg: null, reps, warmup: false, done: false, ...extra })
const session = (exerciseId: string, s: SessionSet, extra: Partial<Session> = {}): Session =>
  ({ date: todayLocal(), name: '', startedAt: now, elapsedMs: 0, runningSince: now, items: [{ exerciseId, sets: [s] }], ...extra })
const savedSet = async () => (await db.loadAll()).workouts[0]?.sets[0]

test('a time set counts down to its target, then logs it and ticks the set', async () => {
  await db.saveSession(session('plank', set(60)))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  expect(screen.getByRole('timer', { name: 'Plank set 1 timer' })).toHaveTextContent(/Get ready/)
  now += 63_000
  await waitFor(async () => expect(await savedSet()).toMatchObject({ exerciseId: 'plank', seconds: 60, done: true }), { timeout: 3000 })
  expect(screen.getByRole('button', { name: 'Complete Plank set 1' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('timer', { name: 'Plank set 1 timer' })).not.toBeInTheDocument()
})

test("the end of a time set flashes full screen until tapped", async () => {
  await db.saveSession(session('plank', set(60)))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  now += 63_000
  const flash = await screen.findByRole('alert', {}, { timeout: 3000 })
  expect(flash).toHaveTextContent("Time's up")
  expect(flash).toHaveTextContent('Plank set 1 done')
  await user.click(flash)
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
})

test('the end of a rest flashes too', async () => {
  await db.saveSession(session('plank', set(60, { done: true }), { rest: { setId: 's1', target: 90, elapsedMs: 0, runningSince: now } }))
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await screen.findByRole('timer', { name: 'Rest timer' })
  now += 90_000
  expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Rest over')
  await waitFor(() => expect(screen.queryByRole('timer', { name: 'Rest timer' })).not.toBeInTheDocument())
})

test('a timer that ran out while the app was closed logs the target on reopening, without a flash', async () => {
  await db.saveSession(session('plank', set(60), { timer: { setId: 's1', target: 60, elapsedMs: 0, runningSince: now - 70_000 } }))
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await waitFor(async () => expect(await savedSet()).toMatchObject({ seconds: 60, done: true }), { timeout: 3000 })
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('with no target it counts up, and Stop logs the time done', async () => {
  await db.saveSession(session('plank', set(null)))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  now += 45_000
  await user.click(screen.getByRole('button', { name: 'Stop and log' }))
  await waitFor(async () => expect(await savedSet()).toMatchObject({ seconds: 42, done: true }))
})

test('a run: stopwatch fills the time, distance gives the pace, then tick to save', async () => {
  await db.saveSession(session('treadmill-run', set(null, { metres: null })))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Treadmill run set 1' }))
  now += 1_513_000
  await user.click(screen.getByRole('button', { name: 'Stop and log' }))
  expect(await screen.findByLabelText('Treadmill run set 1 time')).toHaveValue('25:10')
  expect(screen.getByRole('button', { name: 'Complete Treadmill run set 1' })).toHaveAttribute('aria-pressed', 'false')
  await user.click(screen.getByRole('button', { name: 'Complete Treadmill run set 1' }))
  expect(await screen.findByText('Enter the distance and time first')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Treadmill run set 1 distance (km)'), '5')
  expect(await screen.findByText('5:02 /km')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Complete Treadmill run set 1' }))
  await waitFor(async () => expect(await savedSet()).toMatchObject({ metres: 5000, seconds: 1510, done: true }))
})

const twoSets = (exerciseId: string, a: SessionSet, b: SessionSet): Session =>
  ({ date: todayLocal(), name: '', startedAt: now, elapsedMs: 0, runningSince: now, items: [{ exerciseId, sets: [a, b] }] })

test('ticking a set by hand mid-timer ends the timer, so it cannot later un-tick the set', async () => {
  await db.saveSession(session('plank', set(60)))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  now += 30_000
  await user.click(screen.getByRole('button', { name: 'Complete Plank set 1' }))
  await waitFor(async () => expect(await savedSet()).toMatchObject({ seconds: 60 }))
  now += 40_000
  await new Promise((r) => setTimeout(r, 1200))
  expect(await savedSet()).toMatchObject({ seconds: 60 })
  expect(screen.getByRole('button', { name: 'Complete Plank set 1' })).toHaveAttribute('aria-pressed', 'true')
})

test('a second timer on the same set still logs when it runs out', async () => {
  await db.saveSession(session('plank', set(60)))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  now += 63_000
  await waitFor(async () => expect(await savedSet()).toMatchObject({ done: true }), { timeout: 3000 })
  await user.click(screen.getByRole('button', { name: 'Complete Plank set 1' }))
  await waitFor(async () => expect(await savedSet()).toBeUndefined())
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  now += 63_000
  await waitFor(async () => expect(await savedSet()).toMatchObject({ seconds: 60, done: true }), { timeout: 3000 })
})

test('starting a timer on another set logs the running one first', async () => {
  await db.saveSession(twoSets('plank', set(null), set(null, { id: 's2' })))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Start timer for Plank set 1' }))
  now += 43_000
  await user.click(screen.getByRole('button', { name: 'Start timer for Plank set 2' }))
  await waitFor(async () => expect(await savedSet()).toMatchObject({ id: 's1', seconds: 40, done: true }))
  expect(screen.getByRole('timer', { name: 'Plank set 2 timer' })).toBeInTheDocument()
})

test('the Resume workout bar also resumes a paused set timer', async () => {
  await db.saveSession(session('plank', set(60), { runningSince: null, elapsedMs: 5000, timer: { setId: 's1', target: 60, elapsedMs: 10_000, runningSince: null } }))
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: /Resume workout/ }))
  await waitFor(async () => expect((await db.loadSession())?.timer?.runningSince).toBe(now))
})

test('time fields use a keyboard that has a colon', async () => {
  await db.saveSession(session('treadmill-run', set(null, { metres: null })))
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  expect(await screen.findByLabelText('Treadmill run set 1 time')).not.toHaveAttribute('inputmode', 'numeric')
})
