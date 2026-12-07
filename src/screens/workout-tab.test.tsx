import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import { addDays, weekday } from '../domain/schedule'
import { StoreProvider, todayLocal } from '../state/store'
import { Workout } from './Workout'
import { WorkoutMode } from './WorkoutMode'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})
afterEach(() => vi.restoreAllMocks())

const renderTab = () => render(<StoreProvider><Workout /><WorkoutMode /></StoreProvider>)
const dayButton = (date: string) => screen.getByRole('button', { name: new RegExp(`^${new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`) })

test('with nothing planned, Today says rest day and can still start a workout', async () => {
  const user = userEvent.setup()
  renderTab()
  const today = await screen.findByRole('region', { name: 'Today' })
  expect(within(today).getByText('Rest day')).toBeInTheDocument()
  await user.click(within(today).getByRole('button', { name: 'Start a workout' }))
  expect(await screen.findByText('Add your first exercise to get going.')).toBeInTheDocument()
})

test("Today shows the routine's muscles and exercise count", async () => {
  await db.saveRoutine({ id: 'r1', name: 'Legs', items: [{ exerciseId: 'squat', sets: 3 }, { exerciseId: 'deadlift', sets: 3 }], repeat: [weekday(todayLocal())] })
  renderTab()
  const today = await screen.findByRole('region', { name: 'Today' })
  expect(within(today).getByText('Legs')).toBeInTheDocument()
  expect(within(today).getByText('2 exercises')).toBeInTheDocument()
  expect(await within(today).findByText('Quads')).toBeInTheDocument()
  expect(within(today).getByText('Glutes')).toBeInTheDocument()
})

test('the calendar marks trained days, and a day opens to add a workout from a routine', async () => {
  const t = todayLocal()
  await db.saveWorkout(wo(t, [s('squat', 100, 8)]))
  await db.saveRoutine({ id: 'r1', name: 'Push', items: [{ exerciseId: 'bench-press', sets: 3 }], repeat: [] })
  const user = userEvent.setup()
  renderTab()
  await screen.findByRole('region', { name: 'Today' })
  expect(dayButton(t)).toHaveAccessibleName(/trained/)
  await user.click(dayButton(t))
  const panel = await screen.findByRole('region', { name: /plan for/i })
  expect(within(panel).getByText('Squat')).toBeInTheDocument()
  await user.click(within(panel).getByRole('button', { name: 'Add Workout' }))
  await user.click(within(panel).getByRole('button', { name: 'Push' }))
  await waitFor(async () => expect((await db.loadAll()).plans).toEqual([expect.objectContaining({ date: t, name: 'Push', routineId: 'r1' })]))
  expect(within(screen.getByRole('region', { name: 'Today' })).getByText('Push')).toBeInTheDocument()
})

test('a workout from scratch shows the last weight while filling it in', async () => {
  const t = todayLocal()
  await db.saveWorkout(wo(addDays(t, -3), [s('squat', 100, 8)]))
  const user = userEvent.setup()
  renderTab()
  await screen.findByRole('region', { name: 'Today' })
  await user.click(dayButton(t))
  await user.click(await screen.findByRole('button', { name: 'Add Workout' }))
  await user.click(screen.getByRole('button', { name: 'From scratch' }))
  const sheet = await screen.findByRole('dialog', { name: 'New workout' })
  await user.click(within(sheet).getByRole('button', { name: 'Add an exercise' }))
  const picker = await screen.findByRole('dialog', { name: 'Add an exercise' })
  await user.click(within(picker).getByRole('button', { name: 'Squat' }))
  await user.click(within(picker).getByRole('button', { name: 'Add 1 exercise' }))
  await within(sheet).findByLabelText('Squat sets')
  expect(within(sheet).getByText(/Last: 100 kg × 8/)).toBeInTheDocument()
  const sets = within(sheet).getByLabelText('Squat sets')
  await user.clear(sets); await user.type(sets, '4')
  await user.click(within(sheet).getByRole('button', { name: 'Save' }))
  await waitFor(async () => expect((await db.loadAll()).plans).toEqual([expect.objectContaining({ date: t, items: [{ exerciseId: 'squat', sets: 4 }] })]))
})

test('a routine is built with repeat days, weights and reps, and opens exercise history', async () => {
  await db.saveWorkout(wo('2026-11-30', [s('squat', 100, 8)]))
  const user = userEvent.setup()
  renderTab()
  await user.click(await screen.findByRole('button', { name: 'New routine' }))
  const sheet = await screen.findByRole('dialog', { name: 'New routine' })
  await user.type(within(sheet).getByLabelText('Routine name'), 'Legs')
  await user.click(within(sheet).getByRole('button', { name: 'Tue' }))
  await user.click(within(sheet).getByRole('button', { name: 'Add an exercise' }))
  const picker = await screen.findByRole('dialog', { name: 'Add an exercise' })
  await user.click(within(picker).getByRole('button', { name: 'Squat' }))
  await user.click(within(picker).getByRole('button', { name: 'Add 1 exercise' }))
  await within(sheet).findByLabelText('Squat sets')
  await user.type(within(sheet).getByLabelText('Squat weight (kg)'), '100')
  await user.type(within(sheet).getByLabelText('Squat reps'), '5')
  await user.click(within(sheet).getByRole('button', { name: 'Squat history' }))
  const hist = await screen.findByRole('dialog', { name: 'Squat history' })
  expect(within(hist).getByText('100 kg × 8')).toBeInTheDocument()
  await user.click(within(hist).getByRole('button', { name: 'Close' }))
  await user.click(within(screen.getByRole('dialog', { name: 'New routine' })).getByRole('button', { name: 'Save' }))
  await waitFor(async () => expect((await db.loadAll()).routines).toEqual([expect.objectContaining({ name: 'Legs', repeat: [2], items: [{ exerciseId: 'squat', sets: 3, kg: 100, reps: 5 }] })]))
  expect(await screen.findByRole('button', { name: /^Legs/ })).toBeInTheDocument()
})

test('removing a repeating routine from one day makes that day a rest day', async () => {
  const t = todayLocal()
  await db.saveRoutine({ id: 'r1', name: 'Push', items: [{ exerciseId: 'bench-press', sets: 3 }], repeat: [weekday(t)] })
  const user = userEvent.setup()
  renderTab()
  await screen.findByRole('region', { name: 'Today' })
  await user.click(dayButton(t))
  await user.click(within(await screen.findByRole('region', { name: /plan for/i })).getByRole('button', { name: 'Remove' }))
  await waitFor(async () => expect((await db.loadAll()).plans).toEqual([{ date: t, name: '', items: [] }]))
  expect(within(screen.getByRole('region', { name: 'Today' })).getByText('Rest day')).toBeInTheDocument()
})
