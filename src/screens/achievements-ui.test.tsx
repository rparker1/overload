import { beforeEach, expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import type { SessionSet } from '../domain/types'
import { todayLocal } from '../state/store'
import App from '../App'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile) // male, 80 kg
})

test('Rank lists achievements locked until earned, and milestones only for logged exercises', async () => {
  await db.saveWorkout(wo('2026-11-02', [s('squat', 100, 5)]))
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Rank' }))
  const list = await screen.findByRole('region', { name: 'Achievements' })
  expect(within(list).getByText(/of \d+ unlocked/)).toBeInTheDocument()
  expect(within(list).getByRole('listitem', { name: /First workout, unlocked/ })).toBeInTheDocument()
  expect(within(list).getByRole('listitem', { name: /100 workouts, locked/ })).toBeInTheDocument()
  expect(within(list).getByRole('listitem', { name: /100 kg · 2 plates, unlocked/ })).toBeInTheDocument()
  expect(within(list).getByRole('listitem', { name: /140 kg · 3 plates, locked/ })).toBeInTheDocument()
  expect(within(list).queryByText('Bodyweight bench')).not.toBeInTheDocument() // bench never logged
})

test('finishing a workout shows the review, with a celebration for a new milestone', async () => {
  await db.saveWorkout(wo('2026-11-02', [s('bench-press', 90, 1)]))
  const set: SessionSet = { id: 'x1', kg: 100, reps: 1, warmup: false, done: false }
  await db.saveSession({ date: todayLocal(), name: 'Push', startedAt: Date.now(), elapsedMs: 0, runningSince: Date.now(), items: [{ exerciseId: 'bench-press', sets: [set] }] })
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Complete Bench press set 1' }))
  await user.click(screen.getByRole('button', { name: 'Exit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Finish workout' }))
  await user.click(within(await screen.findByRole('dialog', { name: 'Save as a routine?' })).getByRole('button', { name: 'Not now' }))

  const party = await screen.findByRole('dialog', { name: 'Milestone reached' })
  expect(within(party).getByText('100 kg · 2 plates')).toBeInTheDocument()
  await user.click(party)

  const review = await screen.findByRole('dialog', { name: 'Workout review' })
  expect(within(review).getByRole('region', { name: 'Personal bests' })).toHaveTextContent('Bench press')
  expect(within(review).getByRole('region', { name: 'Milestones broken' })).toHaveTextContent('100 kg · 2 plates')
  await user.click(within(review).getByRole('button', { name: 'Done' }))
  expect(screen.queryByRole('dialog', { name: 'Workout review' })).not.toBeInTheDocument()
}, 20000)
