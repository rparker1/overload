import { beforeEach, expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile } from '../domain/fixtures'
import { StoreProvider } from '../state/store'
import App from '../App'
import { Log } from './Log'
import { Progress } from './Progress'
import { Settings } from './Settings'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
})

test('setup asks what else to track, and BMI asks for height', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Get started' }))
  await user.click(await screen.findByRole('button', { name: 'Female' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }))
  await user.type(await screen.findByLabelText('Bodyweight (kg)'), '64')
  await user.click(screen.getByRole('button', { name: 'Continue' }))

  expect(await screen.findByRole('heading', { name: 'What else do you want to track?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Waist' }))
  await user.click(screen.getByRole('button', { name: 'BMI' }))
  expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
  await user.type(screen.getByLabelText('Height (cm)'), '168')
  await user.click(screen.getByRole('button', { name: 'Start' }))

  await screen.findByText(/Level 1 → 2/)
  const saved = (await db.loadAll()).profile!
  expect(saved.track).toEqual(['waist', 'bmi'])
  expect(saved.heightCm).toBe(168)
  expect(saved.bodyweights.map((b) => b.kg)).toEqual([64])
}, 15000)

test('pull-ups take total weight, pre-filled with bodyweight, and store the added part', async () => {
  await db.saveProfile(profile) // 80 kg
  const user = userEvent.setup()
  render(<StoreProvider><Log /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Pull-up' }))
  const w = screen.getByLabelText('Weight (kg)')
  expect(w).toHaveValue(80)
  expect(screen.getByText(/includes your 80 kg bodyweight/i)).toBeInTheDocument()

  await user.clear(w); await user.type(w, '90')
  await user.type(screen.getByLabelText('Reps'), '6')
  await user.click(screen.getByRole('button', { name: 'Log set' }))
  expect(await screen.findByText('90 kg × 6')).toBeInTheDocument()
  expect((await db.loadAll()).workouts[0].sets[0].kg).toBe(10)
}, 15000)

test('a pull-up total below bodyweight is refused', async () => {
  await db.saveProfile(profile)
  const user = userEvent.setup()
  render(<StoreProvider><Log /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Pull-up' }))
  const w = screen.getByLabelText('Weight (kg)')
  await user.clear(w); await user.type(w, '70')
  await user.type(screen.getByLabelText('Reps'), '6')
  await user.click(screen.getByRole('button', { name: 'Log set' }))
  expect((await db.loadAll()).workouts).toEqual([])
}, 15000)

test('Body shows bodyweight and the chosen measurements, and saves an entry', async () => {
  await db.saveProfile({ ...profile, track: ['waist'] })
  const user = userEvent.setup()
  render(<StoreProvider><Progress /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Body' }))
  const chips = screen.getByRole('group', { name: 'Measurements' })
  expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['Bodyweight', 'Waist'])

  await user.click(within(chips).getByRole('button', { name: 'Waist' }))
  await user.type(screen.getByLabelText('Waist today (cm)'), '84')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByLabelText(/Delete waist on/)).toBeInTheDocument()
  expect((await db.loadAll()).profile!.measurements).toEqual([expect.objectContaining({ key: 'waist', value: 84 })])
}, 15000)

test('Settings changes what is tracked', async () => {
  await db.saveProfile(profile)
  const user = userEvent.setup()
  render(<StoreProvider><Settings /></StoreProvider>)
  const chest = await screen.findByRole('button', { name: 'Chest' })
  expect(chest).toHaveAttribute('aria-pressed', 'false')
  await user.click(chest)
  expect(chest).toHaveAttribute('aria-pressed', 'true')
  expect((await db.loadAll()).profile!.track).toEqual(['chest'])
}, 15000)
