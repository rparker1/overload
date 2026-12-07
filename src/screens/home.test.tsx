import { beforeEach, expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile, s, wo } from '../domain/fixtures'
import { StoreProvider, todayLocal } from '../state/store'
import { Home } from './Home'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})

test('home shows which days this week were trained and the latest records', async () => {
  const today = todayLocal()
  const weekAgo = new Date(Date.parse(today) - 7 * 864e5).toISOString().slice(0, 10)
  await db.saveWorkout(wo(weekAgo, [s('squat', 100, 8)]))
  await db.saveWorkout(wo(today, [s('squat', 110, 8)]))
  render(<StoreProvider><Home go={() => {}} /></StoreProvider>)
  expect(await screen.findAllByLabelText(/, trained$/)).toHaveLength(1)
  expect(screen.getAllByLabelText(/, rest$/)).toHaveLength(6)
  const card = screen.getByText('Recent records').closest('.glass') as HTMLElement
  expect(within(card).getByText('Squat')).toBeInTheDocument()
})

test('home shows a muscle fatigue map that lights the muscles trained this week', async () => {
  await db.saveWorkout(wo(todayLocal(), [s('bench-press', 100, 8)]))
  const { container } = render(<StoreProvider><Home go={() => {}} /></StoreProvider>)
  const card = (await screen.findByText('Muscle fatigue')).closest('.glass') as HTMLElement
  await within(card).findByText(/Chest/)
  const fill = (r: string) => (container.querySelector(`polygon[data-region="${r}"]`) as SVGElement).style.fill
  expect(fill('chest')).not.toBe(fill('quadriceps'))
  expect(container.querySelectorAll('svg[aria-label$="view"]')).toHaveLength(2)
})
