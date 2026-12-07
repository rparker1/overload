import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import type { Session, SessionSet } from '../domain/types'
import { StoreProvider, todayLocal } from '../state/store'
import App from '../App'
import { WorkoutMode } from './WorkoutMode'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile) // 80 kg
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

let n = 0
const set = (kg: number | null, reps: number | null): SessionSet => ({ id: `x${n++}`, kg, reps, warmup: false, done: false })
const running = (items: Session['items'], date = todayLocal()): Session =>
  ({ date, name: 'Push', startedAt: Date.now(), elapsedMs: 0, runningSince: Date.now(), items })

test("starting today's routine opens workout mode, ticking saves sets, finishing drops the rest", async () => {
  await db.saveRoutine({ id: 'r1', name: 'Push', items: [{ exerciseId: 'bench-press', sets: 2, kg: 60, reps: 8 }], repeat: [1, 2, 3, 4, 5, 6, 7] })
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Workout' }))
  const today = await screen.findByRole('region', { name: 'Today' })
  expect(within(today).getByText('Push')).toBeInTheDocument()
  expect(within(today).getByText('1 exercise')).toBeInTheDocument()
  await user.click(within(today).getByRole('button', { name: 'Start workout' }))

  expect(await screen.findByRole('timer', { name: 'Workout time' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Home' })).not.toBeInTheDocument() // nav hidden
  expect(screen.getByLabelText('Bench press set 1 weight (kg)')).toHaveValue(60)
  expect(screen.getByLabelText('Bench press set 2 reps')).toHaveValue(8)
  await user.click(screen.getByRole('button', { name: 'Complete Bench press set 1' }))
  await waitFor(async () => expect((await db.loadAll()).workouts[0]?.sets).toEqual([expect.objectContaining({ exerciseId: 'bench-press', kg: 60, reps: 8, done: true })]))

  await user.click(screen.getByRole('button', { name: 'Exit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Finish workout' }))
  expect(await screen.findByRole('button', { name: 'Home' })).toBeInTheDocument()
  expect(await db.loadSession()).toBeNull()
  expect((await db.loadAll()).workouts[0].sets).toHaveLength(1)
}, 20000)

test('pausing shows a Resume workout bar on other tabs, and it resumes', async () => {
  await db.saveSession(running([{ exerciseId: 'squat', sets: [set(100, 8)] }]))
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Exit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Pause' }))
  await user.click(await screen.findByRole('button', { name: 'Home' }))
  await user.click(await screen.findByRole('button', { name: /Resume workout/ }))
  expect(await screen.findByRole('timer', { name: 'Workout time' })).toBeInTheDocument()
}, 20000)

test('deleting a workout asks first and removes its ticked sets', async () => {
  await db.saveSession(running([{ exerciseId: 'squat', sets: [set(100, 8)] }]))
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Complete Squat set 1' }))
  await waitFor(async () => expect((await db.loadAll()).workouts).toHaveLength(1))
  await user.click(screen.getByRole('button', { name: 'Exit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Delete workout' }))
  expect(ask).toHaveBeenCalled()
  await waitFor(async () => expect((await db.loadAll()).workouts).toEqual([]))
  expect(await db.loadSession()).toBeNull()
}, 20000)

test('only the first set that beats the old best in a session reports a PR', async () => {
  await db.saveWorkout(wo('2026-11-30', [s('squat', 100, 8)]))
  await db.saveSession(running([{ exerciseId: 'squat', sets: [set(110, 8), set(120, 8)] }]))
  const onXp = vi.fn()
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode onXp={onXp} /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Complete Squat set 1' }))
  await waitFor(() => expect(onXp).toHaveBeenCalledTimes(1))
  await user.click(screen.getByRole('button', { name: 'Complete Squat set 2' }))
  await waitFor(() => expect(onXp).toHaveBeenCalledTimes(2))
  expect(onXp.mock.calls).toEqual([[35, 'Squat'], [10, null]])
}, 20000)

test('pull-ups take total weight and store the added part; below bodyweight is refused', async () => {
  await db.saveSession(running([{ exerciseId: 'pull-up', sets: [set(80, 6), set(80, 6)] }]))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  const w1 = await screen.findByLabelText('Pull-up set 1 weight (kg)')
  await user.clear(w1); await user.type(w1, '90')
  await user.click(screen.getByRole('button', { name: 'Complete Pull-up set 1' }))
  await waitFor(async () => expect((await db.loadAll()).workouts[0]?.sets[0].kg).toBe(10))

  const w2 = screen.getByLabelText('Pull-up set 2 weight (kg)')
  await user.clear(w2); await user.type(w2, '70')
  await user.click(screen.getByRole('button', { name: 'Complete Pull-up set 2' }))
  expect(await screen.findByText('At least your 80 kg bodyweight')).toBeInTheDocument()
  expect((await db.loadAll()).workouts[0].sets).toHaveLength(1)
}, 20000)

test('sets can be added, marked as warm-up, and exercises added from the list', async () => {
  await db.saveSession(running([{ exerciseId: 'squat', sets: [set(100, 8)] }]))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Add set to Squat' }))
  expect(screen.getByLabelText('Squat set 2 weight (kg)')).toHaveValue(100)
  const warm = screen.getByRole('button', { name: 'Mark Squat set 1 as warm-up' })
  await user.click(warm)
  expect(warm).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Add an exercise' }))
  await user.click(within(await screen.findByRole('dialog', { name: 'Add an exercise' })).getByRole('button', { name: 'Plank' }))
  expect(await screen.findByLabelText('Plank set 1 seconds')).toBeInTheDocument()
  expect(screen.queryByLabelText('Plank set 1 weight (kg)')).not.toBeInTheDocument()
}, 20000)

test('workout mode offers the how-to guide where one exists', async () => {
  await db.saveSession(running([{ exerciseId: 'bench-press', sets: [set(60, 8)] }, { exerciseId: 'overhead-press', sets: [set(40, 8)] }]))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'How to do Bench press' }))
  expect(await screen.findByRole('dialog', { name: 'Bench Press: Barbell' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'How to do Overhead press' })).not.toBeInTheDocument()
}, 20000)

test('a workout started after the app resumes the next day goes on the new day', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-07T23:50:00'))
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Workout' }))
  vi.setSystemTime(new Date('2026-12-08T08:00:00'))
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await user.click(await screen.findByRole('button', { name: 'Start a workout' }))
  await screen.findByRole('timer', { name: 'Workout time' })
  expect((await db.loadSession())?.date).toBe('2026-12-08')
}, 20000)
