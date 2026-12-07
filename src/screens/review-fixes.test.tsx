import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { exportJson } from '../data/backup'
import { app, profile, s, wo } from '../domain/fixtures'
import { StoreProvider } from '../state/store'
import { Log } from './Log'
import { Progress } from './Progress'
import { Settings } from './Settings'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const logSquat = async (user: ReturnType<typeof userEvent.setup>, kg: string) => {
  await user.click(await screen.findByRole('button', { name: 'Squat' }))
  const w = screen.getByLabelText('Weight (kg)')
  await user.clear(w); await user.type(w, kg)
  const r = screen.getByLabelText('Reps')
  await user.clear(r); await user.type(r, '8')
  await user.click(screen.getByRole('button', { name: 'Log set' }))
}

test('a set logged after the app resumes the next day goes on the new day', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-07T23:50:00'))
  const user = userEvent.setup()
  render(<StoreProvider><Log /></StoreProvider>)
  await screen.findByRole('button', { name: 'Squat' })
  vi.setSystemTime(new Date('2026-12-08T08:00:00'))
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await logSquat(user, '100')
  expect(await screen.findByText('100 kg × 8')).toBeInTheDocument()
  expect((await db.loadAll()).workouts.map((w) => w.date)).toEqual(['2026-12-08'])
}, 15000)

test('only the first set that beats the old best in a session reports a PR', async () => {
  await db.saveWorkout(wo('2026-11-30', [s('squat', 100, 8)]))
  const onXp = vi.fn()
  const user = userEvent.setup()
  render(<StoreProvider><Log onXp={onXp} /></StoreProvider>)
  await logSquat(user, '110')
  await waitFor(() => expect(onXp).toHaveBeenCalledTimes(1))
  await logSquat(user, '120')
  await waitFor(() => expect(onXp).toHaveBeenCalledTimes(2))
  expect(onXp.mock.calls.map((c) => c[1])).toEqual(['Squat', null])
}, 15000)

test('a past session can be deleted from Progress', async () => {
  await db.saveWorkout(wo('2026-11-23', [s('squat', 100, 8)]))
  await db.saveWorkout(wo('2026-11-30', [s('squat', 1000, 8), s('bench-press', 80, 8)]))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const user = userEvent.setup()
  render(<StoreProvider><Progress /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Squat' }))
  await user.click(await screen.findByRole('button', { name: /Delete Squat on 30 Nov/ }))
  await waitFor(async () => {
    const left = (await db.loadAll()).workouts
    expect(left.flatMap((w) => w.sets.map((x) => x.exerciseId)).sort()).toEqual(['bench-press', 'squat'])
    expect(left.find((w) => w.date === '2026-11-30')!.sets.map((x) => x.kg)).toEqual([80])
  })
}, 15000)

test('saving the profile after an import keeps the imported profile', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const user = userEvent.setup()
  const { container } = render(<StoreProvider><Settings /></StoreProvider>)
  await screen.findByText('Save profile')
  const backup = exportJson(app([], { ...profile, sex: 'female', weeklyTarget: 5 }))
  await user.upload(container.querySelector('input[type=file]') as HTMLInputElement, new File([backup], 'b.json', { type: 'application/json' }))
  await screen.findByText('Backup restored.')
  await user.click(screen.getByText('Save profile'))
  await screen.findByText('Profile saved.')
  const p = (await db.loadAll()).profile!
  expect([p.sex, p.weeklyTarget]).toEqual(['female', 5])
}, 15000)
