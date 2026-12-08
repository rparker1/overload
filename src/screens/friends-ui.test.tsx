import { beforeEach, expect, test } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { cloud } from '../data/cloud'
import type { fakeCloud } from '../test/fakeCloud'
import { profile, s, wo } from '../domain/fixtures'
import type { PublicStats } from '../domain/public'
import type { Exercise } from '../domain/types'
import App from '../App'

const fc = cloud as unknown as ReturnType<typeof fakeCloud>
const pullUp: Exercise = { id: 'wpu', name: 'Weighted pull-up', type: 'weighted', addBodyweight: true, repMin: 5, repMax: 12, incrementKg: 2.5 }
const stats = (level: number, xp: number, squatPct?: number): PublicStats => ({
  level, xp, prs: { wpu: { name: 'Weighted pull-up', kind: 'added', value: 30, reps: 5, date: '2026-12-02' } },
  ranks: squatPct == null ? {} : { squat: { name: 'Squat', status: 'percentile', percentile: squatPct, clamp: null } },
})

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  localStorage.clear()
  fc.server.addPerson({ id: 'test-user', username: 'tester', displayName: 'Tess' })
  fc.server.addPerson({ id: 'amy', username: 'amy', displayName: 'Amy' })
  fc.server.addPerson({ id: 'bob', username: 'bob_lifts', displayName: 'Bob' })
  fc.server.publish('amy', stats(12, 5000, 90))
  fc.server.publish('bob', stats(3, 400, 40))
  fc.server.write('amy', [
    { kind: 'exercise', id: 'wpu', updatedAt: 1, deleted: false, data: pullUp },
    { kind: 'workout', id: 'a1', updatedAt: 1, deleted: false, data: { ...wo('2026-12-02', [s('wpu', 30, 5), s('squat', 120, 5)]), id: 'a1' } },
  ])
  await db.loadAll()
  await db.saveProfile(profile)
})

async function openFriends(user: ReturnType<typeof userEvent.setup>) {
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Rank' }))
  await user.click(await screen.findByRole('button', { name: 'Friends' }))
}
const board = () => screen.getByRole('list', { name: 'Leaderboard' })

test('signed in, the app publishes stats with added weight for bodyweight lifts', async () => {
  await db.saveExercise(pullUp)
  await db.saveWorkout(wo('2026-12-01', [s('wpu', 20, 8)]))
  render(<App />)
  await waitFor(() => expect(fc.server.stats('test-user')?.prs.wpu).toMatchObject({ kind: 'added', value: 20, reps: 8 }), { timeout: 4000 })
})

test('search finds a username and Add sends a request', async () => {
  const user = userEvent.setup()
  await openFriends(user)
  await user.type(screen.getByLabelText('Find by username'), 'bo')
  const hit = (await screen.findByText('@bob_lifts')).closest('li') as HTMLElement
  await user.click(within(hit).getByRole('button', { name: 'Add' }))
  expect((await screen.findAllByText('Requested')).length).toBeGreaterThan(0)
  expect(fc.server.friendships()).toContainEqual({ requester: 'test-user', addressee: 'bob', status: 'pending' })
})

test('an incoming request can be accepted, and the friend joins the leaderboard', async () => {
  fc.server.befriend('amy', 'test-user', 'pending')
  const user = userEvent.setup()
  await openFriends(user)
  const req = (await screen.findByRole('list', { name: 'Friend requests' }))
  await user.click(within(req).getByRole('button', { name: 'Accept Amy' }))
  await waitFor(() => expect(within(board()).getByText('Amy')).toBeInTheDocument())
})

test('decline removes the request', async () => {
  fc.server.befriend('amy', 'test-user', 'pending')
  const user = userEvent.setup()
  await openFriends(user)
  await user.click(await screen.findByRole('button', { name: 'Decline Amy' }))
  await waitFor(() => expect(screen.queryByRole('list', { name: 'Friend requests' })).not.toBeInTheDocument())
  expect(fc.server.friendships()).toEqual([])
})

test('the leaderboard sorts by level, and by a lift\'s rank when picked', async () => {
  fc.server.befriend('test-user', 'amy'); fc.server.befriend('bob', 'test-user')
  const user = userEvent.setup()
  await openFriends(user)
  await waitFor(() => expect(within(board()).getAllByRole('listitem').map((li) => li.dataset.name)).toEqual(['Amy', 'Bob', 'Tess']))
  await user.selectOptions(screen.getByLabelText('Sort by'), 'squat')
  await waitFor(() => expect(within(board()).getAllByRole('listitem').map((li) => li.dataset.name)).toEqual(['Amy', 'Bob', 'Tess']))
  expect(within(board()).getByText('Top 10%')).toBeInTheDocument()
})

test('a friend\'s profile shows their PRs and recent workouts, with loaded lifts as added weight', async () => {
  fc.server.befriend('test-user', 'amy')
  const user = userEvent.setup()
  await openFriends(user)
  await user.click(await within(board()).findByRole('button', { name: /Amy/ }))
  const sheet = await screen.findByRole('dialog', { name: 'Amy' })
  expect(within(sheet).getByText('@amy')).toBeInTheDocument()
  expect(within(sheet).getByText('+30 kg × 5')).toBeInTheDocument()
  expect(await within(sheet).findByText(/BW \+ 30 kg/)).toBeInTheDocument()
})

test('removing a friend takes them off the leaderboard', async () => {
  fc.server.befriend('test-user', 'amy')
  const user = userEvent.setup()
  await openFriends(user)
  await user.click(await within(board()).findByRole('button', { name: /Amy/ }))
  await user.click(within(await screen.findByRole('dialog', { name: 'Amy' })).getByRole('button', { name: 'Remove friend' }))
  await waitFor(() => expect(within(board()).queryByText('Amy')).not.toBeInTheDocument())
  expect(fc.server.friendships()).toEqual([])
})

test('a pending friend\'s stats and workouts stay hidden', async () => {
  fc.server.befriend('test-user', 'amy', 'pending')
  const user = userEvent.setup()
  await openFriends(user)
  await screen.findByText('Requested')
  await screen.findByRole('list', { name: 'Leaderboard' })
  expect(within(board()).queryByText('Amy')).not.toBeInTheDocument()
  expect(screen.queryByText(/BW \+ 30 kg/)).not.toBeInTheDocument()
})

test('offline shows a plain message', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Rank' }))
  fc.server.offline = true
  await user.click(await screen.findByRole('button', { name: 'Friends' }))
  expect(await screen.findByText("Can't reach friends right now. Check your connection.")).toBeInTheDocument()
})

test('Settings shows your public card and saves a new display name', async () => {
  await db.saveExercise(pullUp)
  await db.saveWorkout(wo('2026-12-01', [s('wpu', 20, 8)]))
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Settings' }))
  const card = (await screen.findByText('This is what friends see')).closest('.glass') as HTMLElement
  expect(await within(card).findByText('@tester')).toBeInTheDocument()
  expect(within(card).getByText('+20 kg × 8')).toBeInTheDocument()
  const name = within(card).getByLabelText('Display name')
  await user.clear(name); await user.type(name, 'Tess P')
  await user.click(within(card).getByRole('button', { name: 'Save name' }))
  expect(await within(card).findByText('Tess P')).toBeInTheDocument()
  expect((await fc.social.lists('test-user')).me?.displayName).toBe('Tess P')
})

test('a friend action that fails says so', async () => {
  fc.server.befriend('amy', 'test-user', 'pending')
  const user = userEvent.setup()
  await openFriends(user)
  const { vi } = await import('vitest')
  vi.spyOn(fc.social, 'accept').mockRejectedValueOnce(new Error('new row violates row-level security policy'))
  await user.click(await screen.findByRole('button', { name: 'Accept Amy' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("That didn't go through. Try again.")
})
