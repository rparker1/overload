import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import type { Session, SessionSet } from '../domain/types'
import { StoreProvider, todayLocal } from '../state/store'
import { WorkoutMode } from './WorkoutMode'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})
afterEach(() => vi.restoreAllMocks())

const set = (id: string): SessionSet => ({ id, kg: 100, reps: 8, warmup: false, done: false })
const open = async (exerciseId: string, name: string) => {
  const now = Date.now()
  const sess: Session = { date: todayLocal(), name: '', startedAt: now, elapsedMs: 0, runningSince: now, items: [{ exerciseId, sets: [set('a'), set('b')] }] }
  await db.saveSession(sess)
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: `${name} history` }))
  return screen.findByRole('dialog', { name: `${name} history` })
}

test('shows the progression and one row per past session, newest first, without today', async () => {
  await db.saveWorkout(wo('2026-06-01', [s('squat', 100, 8), s('squat', 100, 8), s('squat', 100, 8)]))
  await db.saveWorkout(wo('2026-06-08', [s('squat', 60, 10, { warmup: true }), s('squat', 100, 8), s('squat', 110, 5), s('squat', 100, 8)]))
  await db.saveWorkout(wo(todayLocal(), [s('squat', 200, 1)]))
  const sheet = await open('squat', 'Squat')
  expect(within(sheet).getByText('Estimated max')).toBeInTheDocument()
  expect(sheet.querySelector('.num')).toHaveTextContent('128.5kg') // Epley 110 × 5 from the latest past session
  const rows = within(sheet).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('8 Jun')
  expect(rows[0]).toHaveTextContent('Top set 110 kg × 5 · 3 sets')
  expect(rows[1]).toHaveTextContent('1 Jun')
  expect(rows[1]).toHaveTextContent('3 × 8 @ 100 kg')
  expect(within(sheet).queryByText(/200 kg/)).not.toBeInTheDocument()
})

test('lists only the last 5 sessions', async () => {
  for (const d of ['01', '02', '03', '04', '05', '06', '07']) await db.saveWorkout(wo(`2026-06-${d}`, [s('squat', 100, 8)]))
  const rows = within(await open('squat', 'Squat')).getAllByRole('listitem')
  expect(rows).toHaveLength(5)
  expect(rows[0]).toHaveTextContent('7 Jun')
  expect(rows[4]).toHaveTextContent('3 Jun')
})

test('uses the display unit', async () => {
  await db.saveProfile({ ...profile, unit: 'lb' })
  await db.saveWorkout(wo('2026-06-01', [s('squat', 100, 8), s('squat', 100, 8)]))
  const sheet = await open('squat', 'Squat')
  expect(within(sheet).getByRole('listitem')).toHaveTextContent('2 × 8 @ 220.5 lb')
  expect(sheet.querySelector('.num')).toHaveTextContent('279.5lb')
})

test('timed exercises chart the best hold', async () => {
  await db.saveWorkout(wo('2026-06-01', [s('plank', 0, 30, { seconds: 30 }), s('plank', 0, 30, { seconds: 30 })]))
  const sheet = await open('plank', 'Plank')
  expect(within(sheet).getByText('Best hold')).toBeInTheDocument()
  expect(sheet.querySelector('.num')).toHaveTextContent('30s')
  expect(within(sheet).getByRole('listitem')).toHaveTextContent('2 × 0:30')
})

test('says so when there is no history yet', async () => {
  await db.saveWorkout(wo(todayLocal(), [s('squat', 100, 8)]))
  const sheet = await open('squat', 'Squat')
  expect(within(sheet).getByText('No past sessions of Squat yet.')).toBeInTheDocument()
  expect(within(sheet).queryByRole('listitem')).not.toBeInTheDocument()
})
