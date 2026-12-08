import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import { startSession } from '../domain/schedule'
import type { Session, SessionSet } from '../domain/types'
import { StoreProvider, todayLocal } from '../state/store'
import { WorkoutMode } from './WorkoutMode'

let now = 0
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
  now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
})
afterEach(() => vi.restoreAllMocks())

const set = (id: string, kg: number | null, reps: number | null, extra: Partial<SessionSet> = {}): SessionSet => ({ id, kg, reps, warmup: false, done: false, ...extra })
const session = (exerciseId: string, sets: SessionSet[]): Session =>
  ({ date: todayLocal(), name: '', startedAt: now, elapsedMs: 0, runningSince: now, items: [{ exerciseId, sets }] })
const show = async (sess: Session) => {
  await db.saveSession(sess)
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  return user
}

test('ticking a working set starts the exercise rest; +30 s adds and Skip ends it', async () => {
  const user = await show(session('squat', [set('a', 100, 8), set('b', 100, 8)]))
  await user.click(await screen.findByRole('button', { name: 'Complete Squat set 1' }))
  const rest = await screen.findByRole('timer', { name: 'Rest timer' })
  expect(rest).toHaveTextContent('3:00')
  await user.click(screen.getByRole('button', { name: 'Add 30 seconds' }))
  expect(rest).toHaveTextContent('3:30')
  await user.click(screen.getByRole('button', { name: 'Skip rest' }))
  await waitFor(() => expect(screen.queryByRole('timer', { name: 'Rest timer' })).not.toBeInTheDocument())
})

test('the rest ends by itself when the time is up', async () => {
  const user = await show(session('plank', [set('a', null, 30), set('b', null, 30)]))
  await user.click(await screen.findByRole('button', { name: 'Complete Plank set 1' }))
  expect(await screen.findByRole('timer', { name: 'Rest timer' })).toHaveTextContent('1:00')
  now += 61_000
  await waitFor(() => expect(screen.queryByRole('timer', { name: 'Rest timer' })).not.toBeInTheDocument(), { timeout: 3000 })
  expect((await db.loadSession())?.rest).toBeUndefined()
})

test('a warm-up set starts no rest', async () => {
  const user = await show(session('squat', [set('a', 60, 8, { warmup: true }), set('b', 100, 8)]))
  await user.click(await screen.findByRole('button', { name: 'Complete Squat set 1' }))
  await waitFor(async () => expect((await db.loadSession())?.items[0].sets[0].done).toBe(true))
  expect(screen.queryByRole('timer', { name: 'Rest timer' })).not.toBeInTheDocument()
})

test('rest can be changed per exercise and is remembered', async () => {
  const user = await show(session('squat', [set('a', 100, 8), set('b', 100, 8)]))
  await user.selectOptions(await screen.findByLabelText('Squat rest'), '1:30')
  await waitFor(async () => expect((await db.loadAll()).exercises.find((e) => e.id === 'squat')?.restSeconds).toBe(90))
  await user.click(screen.getByRole('button', { name: 'Complete Squat set 1' }))
  expect(await screen.findByRole('timer', { name: 'Rest timer' })).toHaveTextContent('1:30')
})

test('the first set shows why it was suggested', async () => {
  await db.saveWorkout(wo('2026-12-01', [s('squat', 100, 12), s('squat', 100, 12)]))
  const data = await db.loadAll()
  await show(startSession({ date: todayLocal(), name: '', items: [{ exerciseId: 'squat', sets: 3 }] }, data, now))
  expect(await screen.findByText('All sets hit 12 last time → +2.5 kg')).toBeInTheDocument()
  expect(screen.getByLabelText('Squat set 1 weight (kg)')).toHaveValue(102.5)
})

test('a set under the rep range lowers the untouched sets after it', async () => {
  const aim = { kg: 100, reps: 8, note: '' }
  const user = await show(session('squat', [set('a', 100, 8, { aim }), set('b', 100, 8, { aim }), set('c', 90, 8, { aim })]))
  const reps = await screen.findByLabelText('Squat set 1 reps')
  await user.clear(reps)
  await user.type(reps, '5')
  await user.click(screen.getByRole('button', { name: 'Complete Squat set 1' }))
  await waitFor(() => expect(screen.getByLabelText('Squat set 2 weight (kg)')).toHaveValue(95))
  expect(screen.getByText('Got 5, under 8 → 95 kg')).toBeInTheDocument()
  expect(screen.getByLabelText('Squat set 3 weight (kg)')).toHaveValue(90) // the user changed this one
})

test('a run suggests last time\'s distance', async () => {
  await db.saveExercise((await import('../data/catalogue')).CATALOGUE.find((e) => e.id === 'treadmill-run')!)
  await db.saveWorkout(wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 5000, seconds: 1510 })]))
  const data = await db.loadAll()
  await show(startSession({ date: todayLocal(), name: '', items: [{ exerciseId: 'treadmill-run', sets: 1 }] }, data, now))
  expect(await screen.findByLabelText('Treadmill run set 1 distance (km)')).toHaveValue(5)
  expect(screen.getByText('Same distance, beat 25:10')).toBeInTheDocument()
})
