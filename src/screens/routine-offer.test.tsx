import { beforeEach, expect, test } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { CATALOGUE } from '../data/catalogue'
import { profile, s, wo } from '../domain/fixtures'
import type { Session, SessionSet } from '../domain/types'
import { StoreProvider, todayLocal } from '../state/store'
import { WorkoutMode } from './WorkoutMode'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
  await db.saveExercise(CATALOGUE.find((e) => e.id === 'bench-press')!)
})

let n = 0
const set = (kg: number | null, reps: number | null): SessionSet => ({ id: `x${n++}`, kg, reps, warmup: false, done: false })
const running = (items: Session['items'], extra: Partial<Session> = {}): Session =>
  ({ date: todayLocal(), name: 'Workout', startedAt: Date.now(), elapsedMs: 0, runningSince: Date.now(), items, ...extra })
const finish = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Exit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Finish workout' }))
}

test('finishing a workout not from a routine offers to save it as one', async () => {
  await db.saveSession(running([{ exerciseId: 'bench-press', sets: [set(60, 8), set(60, 8)] }]))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Complete Bench press set 1' }))
  await finish(user)
  const ask = await screen.findByRole('dialog', { name: 'Save as a routine?' })
  expect(within(ask).getByRole('button', { name: 'Save routine' })).toBeDisabled() // 'Workout' isn't a name worth keeping
  await user.type(within(ask).getByLabelText('Routine name'), 'Chest day')
  await user.click(within(ask).getByRole('button', { name: 'Save routine' }))
  await waitFor(async () => expect(await db.loadSession()).toBeNull())
  expect((await db.loadAll()).routines).toEqual([expect.objectContaining({ name: 'Chest day', items: [{ exerciseId: 'bench-press', sets: 2 }], repeat: [] })])
})

test('closing the offer goes back to the workout; Not now finishes without saving', async () => {
  await db.saveSession(running([{ exerciseId: 'bench-press', sets: [set(60, 8)] }]))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Complete Bench press set 1' }))
  await finish(user)
  await user.click(within(await screen.findByRole('dialog', { name: 'Save as a routine?' })).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Save as a routine?' })).not.toBeInTheDocument())
  expect(screen.getByRole('timer', { name: 'Workout time' })).toBeInTheDocument()
  await finish(user)
  await user.click(within(await screen.findByRole('dialog', { name: 'Save as a routine?' })).getByRole('button', { name: 'Not now' }))
  await waitFor(async () => expect(await db.loadSession()).toBeNull())
  expect((await db.loadAll()).routines ?? []).toEqual([])
})

test('finishing a routine workout that went differently offers to update the routine', async () => {
  await db.saveRoutine({ id: 'r1', name: 'Push', items: [{ exerciseId: 'bench-press', sets: 2, kg: 60, reps: 8 }], repeat: [] })
  await db.saveSession(running([{ exerciseId: 'bench-press', sets: [set(60, 8), set(60, 8)] }], { name: 'Push', routineId: 'r1' }))
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Add set to Bench press' }))
  await user.clear(screen.getByLabelText('Bench press set 1 weight (kg)'))
  await user.type(screen.getByLabelText('Bench press set 1 weight (kg)'), '62.5')
  await user.click(screen.getByRole('button', { name: 'Complete Bench press set 1' }))
  await finish(user)
  const ask = await screen.findByRole('dialog', { name: 'Update Push?' })
  expect(within(within(ask).getByRole('list', { name: 'Changes' })).getAllByRole('listitem').map((li) => li.textContent))
    .toEqual(['Bench press: 2 → 3 sets', 'Bench press: 60 kg → 62.5 kg'])
  await user.click(within(ask).getByRole('button', { name: 'Update routine' }))
  await waitFor(async () => expect(await db.loadSession()).toBeNull())
  expect((await db.loadAll()).routines?.[0].items).toEqual([{ exerciseId: 'bench-press', sets: 3, kg: 62.5, reps: 8 }])
})

test('"Same again" only shows for an exercise done before', async () => {
  await db.saveSession(running([{ exerciseId: 'bench-press', sets: [set(60, 10), set(null, null)] }]))
  const user = userEvent.setup()
  const { unmount } = render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Complete Bench press set 1' }))
  await waitFor(() => expect(screen.getByLabelText('Bench press set 2 reps')).toHaveValue(10)) // still filled in
  expect(screen.queryByText('Same again')).not.toBeInTheDocument()
  unmount()

  await db.saveWorkout(wo('2026-01-05', [s('bench-press', 57.5, 10)]))
  await db.saveSession(running([{ exerciseId: 'bench-press', sets: [set(60, 10), set(null, null)] }]))
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Complete Bench press set 1' }))
  expect(await screen.findByText('Same again')).toBeInTheDocument()
})
