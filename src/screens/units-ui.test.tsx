import { beforeEach, expect, test } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile } from '../domain/fixtures'
import { todayLocal } from '../state/store'
import App from '../App'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
})

test('setup asks for bodyweight in kg by default, or lb if chosen', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: /get started/i }))
  await user.click(await screen.findByRole('button', { name: /^male$/i }))
  await user.click(await screen.findByRole('button', { name: /continue/i }))
  expect(await screen.findByLabelText('Bodyweight (kg)')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'lb' }))
  await user.type(screen.getByLabelText('Bodyweight (lb)'), '176')
  await user.click(screen.getByRole('button', { name: /continue/i }))
  await user.click(await screen.findByRole('button', { name: 'Start' }))
  await waitFor(async () => {
    const p = (await db.loadAll()).profile!
    expect(p.unit).toBe('lb')
    expect(p.bodyweights[0].kg).toBeCloseTo(79.83, 2)
  })
}, 20000)

test('switching to lb in Settings shows and takes weights in lb, stored as kg', async () => {
  await db.saveProfile(profile) // 80 kg
  await db.saveSession({ date: todayLocal(), name: 'Push', startedAt: Date.now(), elapsedMs: 0, runningSince: null, items: [{ exerciseId: 'bench-press', sets: [{ id: 'x', kg: 100, reps: 5, warmup: false, done: false }] }] })
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Settings' }))
  const units = await screen.findByRole('group', { name: 'Weight unit' })
  expect(within(units).getByRole('button', { name: 'kg' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(within(units).getByRole('button', { name: 'lb' }))
  expect(await screen.findByLabelText('Bodyweight (lb)')).toHaveValue(176.4)

  await user.click(screen.getByRole('button', { name: /resume workout/i }))
  const input = await screen.findByLabelText('Bench press set 1 weight (lb)')
  expect(input).toHaveValue(220.46)
  await user.clear(input)
  await user.type(input, '225')
  await waitFor(async () => expect((await db.loadSession())!.items[0].sets[0].kg).toBeCloseTo(102.058, 3))
}, 20000)
