import { beforeEach, expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { CATALOGUE } from '../data/catalogue'
import { profile, s, wo } from '../domain/fixtures'
import { StoreProvider } from '../state/store'
import { Progress } from './Progress'
import { WorkoutReview } from './WorkoutReview'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
  await db.saveExercise(CATALOGUE.find((e) => e.id === 'treadmill-run')!)
  await db.saveWorkout(wo('2026-11-20', [s('treadmill-run', 0, 0, { metres: 3000, seconds: 900 })]))
  await db.saveWorkout(wo('2026-11-27', [s('treadmill-run', 0, 0, { metres: 5000, seconds: 1600 })]))
})

test('Progress shows the longest distance and the best pace', async () => {
  await db.saveWorkout(wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 5200, seconds: 1560 })]))
  render(<StoreProvider><Progress /></StoreProvider>)
  expect(await screen.findByText('Longest distance')).toBeInTheDocument()
  expect(screen.getByText('5.20 km')).toBeInTheDocument()
  expect(screen.getByText('Best pace')).toBeInTheDocument()
  expect(screen.getByText('5:00 /km')).toBeInTheDocument()
})

test('the review lists a longer run as a record', async () => {
  await db.saveWorkout(wo('2026-12-01', [s('treadmill-run', 0, 0, { metres: 5200, seconds: 1560 })]))
  render(<StoreProvider><WorkoutReview date="2026-12-01" onClose={() => {}} /></StoreProvider>)
  expect(await screen.findByText('5.20 km longest distance')).toBeInTheDocument()
  expect(screen.getByText('was 5.00 km longest distance')).toBeInTheDocument()
})
