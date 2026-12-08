import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { cloud } from '../data/cloud'
import type { fakeCloud } from '../test/fakeCloud'
import { profile, s, wo } from '../domain/fixtures'
import { todayLocal } from '../state/store'
import { exportJson } from '../data/backup'
import App from '../App'

const fc = cloud as unknown as ReturnType<typeof fakeCloud>
const me = { id: 'test-user', email: 'test@example.com', username: 'tester' }

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  localStorage.clear()
})

const signedOut = () => fc.server.setUser(null)
async function withProfile() { await db.loadAll(); await db.saveProfile(profile) }
async function goToSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /settings/i }))
  return screen.findByText('Account')
}

test('signed out, the app shows the auth screen after the intro', async () => {
  signedOut()
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Get started' }))
  expect(await screen.findByRole('tab', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Create account' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Forgot password' })).toBeInTheDocument()
})

test('registering with a taken username shows "That username is taken" and makes no account', async () => {
  signedOut()
  localStorage.setItem('overload:intro', '1')
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('tab', { name: 'Create account' }))
  await user.type(screen.getByLabelText('Email'), 'new@example.com')
  await user.type(screen.getByLabelText('Username'), 'taken')
  await user.type(screen.getByLabelText('Password'), 'longpassword')
  await user.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('That username is taken')
  expect(await fc.auth.current()).toBeNull()
})

test('registering asks to check email when confirmation is on', async () => {
  signedOut()
  localStorage.setItem('overload:intro', '1')
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('tab', { name: 'Create account' }))
  await user.type(screen.getByLabelText('Email'), 'new@example.com')
  await user.type(screen.getByLabelText('Username'), 'newbie')
  await user.type(screen.getByLabelText('Password'), 'longpassword')
  await user.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Check your email to finish signing up.')
})

test('signing in with existing local data keeps it and uploads it', async () => {
  signedOut()
  await withProfile()
  await db.saveWorkout(wo(todayLocal(), [s('squat', 100, 8)]))
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByText('Create an account to keep your data and add friends')).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true')
  await user.click(screen.getByRole('tab', { name: 'Sign in' }))
  await user.type(screen.getByLabelText('Email'), 'ross@example.com')
  await user.type(screen.getByLabelText('Password'), 'longpassword')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByTestId('xp-total')).toBeInTheDocument()
  await waitFor(() => expect(fc.server.rows('id-ross@example.com').filter((r) => r.kind === 'workout')).toHaveLength(1))
  expect((await db.loadAll()).workouts).toHaveLength(1)
})

test('Settings shows the account, and sign out with unsynced changes warns first', async () => {
  fc.server.setUser(me)
  await withProfile()
  const user = userEvent.setup()
  render(<App />)
  const card = (await goToSettings(user)).closest('.glass') as HTMLElement
  expect(within(card).getByText('test@example.com')).toBeInTheDocument()
  expect(within(card).getByText('@tester')).toBeInTheDocument()
  fc.server.offline = true
  await db.saveWorkout(wo(todayLocal(), [s('squat', 100, 8)]))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await user.click(within(card).getByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/changes? (hasn't|haven't) synced yet and will be lost\. Sign out anyway\?/)))
  expect(await fc.auth.current()).not.toBeNull()
  expect((await db.loadAll()).workouts).toHaveLength(1)
  fc.server.offline = false
  confirm.mockRestore()
})

test('delete account needs DELETE typed, then returns to the auth screen with local data cleared', async () => {
  fc.server.setUser(me)
  await withProfile()
  const user = userEvent.setup()
  render(<App />)
  await goToSettings(user)
  await user.click(screen.getByRole('button', { name: 'Delete account' }))
  const dialog = await screen.findByRole('dialog', { name: 'Delete account' })
  const go = within(dialog).getByRole('button', { name: 'Delete my account' })
  expect(go).toBeDisabled()
  await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'DELETE')
  await user.click(go)
  expect(await screen.findByRole('tab', { name: 'Sign in' })).toBeInTheDocument()
  expect((await db.loadAll()).profile).toBeNull()
})

test('Home shows the waiting dot while changes cannot reach the account', async () => {
  fc.server.setUser(me)
  await withProfile()
  await db.setSyncMeta('owner', me.id)
  fc.server.offline = true
  render(<App />)
  expect(await screen.findByRole('img', { name: /changes? waiting to sync/ })).toBeInTheDocument()
  fc.server.offline = false
})

test('restoring a backup while signed in keeps workouts that are not in the backup', async () => {
  fc.server.setUser(me)
  await withProfile()
  await db.saveWorkout(wo('2026-11-01', [s('squat', 100, 8)]))
  const backup = exportJson({ ...(await db.loadAll()), workouts: [wo('2026-11-02', [s('squat', 105, 8)])] })
  const user = userEvent.setup()
  render(<App />)
  await goToSettings(user)
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const input = document.querySelector('input[type=file]') as HTMLInputElement
  await user.upload(input, new File([backup], 'b.json', { type: 'application/json' }))
  await screen.findByText('Backup restored.')
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/adds and updates.*nothing on this phone is deleted/i))
  expect((await db.loadAll()).workouts.map((w) => w.date).sort()).toEqual(['2026-11-01', '2026-11-02'])
  confirm.mockRestore()
})

test('opening the app with no session but data owned by an account goes straight to the app', async () => {
  signedOut()
  await withProfile()
  await db.setSyncMeta('owner', me.id)
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByTestId('xp-total')).toBeInTheDocument()
  const card = (await goToSettings(user)).closest('.glass') as HTMLElement
  expect(within(card).getByText(/Not signed in/)).toBeInTheDocument()
  await user.click(within(card).getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('heading', { name: 'Sign in again' })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true')
})

test('signing in as a different account while changes are unsynced is refused and keeps the data', async () => {
  signedOut()
  await withProfile()
  await db.setSyncMeta('owner', 'old-account')
  await db.saveWorkout(wo(todayLocal(), [s('squat', 100, 8)]))
  const user = userEvent.setup()
  render(<App />)
  await goToSettings(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await user.type(await screen.findByLabelText('Email'), 'other@example.com')
  await user.type(screen.getByLabelText('Password'), 'longpassword')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/from another account that (hasn't|haven't) synced yet/)
  expect(await fc.auth.current()).toBeNull()
  expect((await db.loadAll()).workouts).toHaveLength(1)
  expect(await db.getSyncMeta('owner')).toBe('old-account')
})

test('a delete that fails leaves syncing running', async () => {
  fc.server.setUser(me)
  await withProfile()
  const user = userEvent.setup()
  render(<App />)
  await goToSettings(user)
  vi.spyOn(fc.auth, 'deleteAccount').mockRejectedValueOnce(new Error('Failed to fetch'))
  await user.click(screen.getByRole('button', { name: 'Delete account' }))
  await user.type(await screen.findByLabelText('Type DELETE to confirm'), 'DELETE')
  await user.click(screen.getByRole('button', { name: 'Delete my account' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to fetch')
  // still live: another phone's edit arrives
  fc.server.write(me.id, [{ kind: 'workout', id: 'from-b', updatedAt: Date.now() + 1000, deleted: false, data: { ...wo('2026-12-01', []), id: 'from-b' } }])
  await waitFor(async () => expect((await db.loadAll()).workouts.some((x) => x.id === 'from-b')).toBe(true))
})

const photo = { id: 'p', date: '2026-12-01', w: 3, h: 4 }

test('sign out warns when a photo has not uploaded yet, even if everything else has synced', async () => {
  fc.server.setUser(me)
  await withProfile()
  const user = userEvent.setup()
  render(<App />)
  const card = (await goToSettings(user)).closest('.glass') as HTMLElement
  vi.spyOn(fc.photos, 'upload').mockRejectedValue(new Error('Internal Server Error'))
  await db.savePhoto(photo, new Uint8Array([1]).buffer)
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await user.click(within(card).getByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/1 change hasn't synced yet and will be lost/)))
  expect(await db.photoBytes('p')).not.toBeNull()
  confirm.mockRestore()
})

test("signing in as another account never sends the last account's photos to it", async () => {
  signedOut()
  await withProfile()
  await db.setSyncMeta('owner', 'old-account')
  await db.savePhoto(photo, new Uint8Array([1]).buffer)
  await db.clearPending(await db.pendingChanges())
  const upload = vi.spyOn(fc.photos, 'upload')
  const user = userEvent.setup()
  render(<App />)
  await goToSettings(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await user.type(await screen.findByLabelText('Email'), 'other@example.com')
  await user.type(screen.getByLabelText('Password'), 'longpassword')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/from another account/)
  expect(upload).not.toHaveBeenCalled()
  expect(await db.photoJobs()).toEqual([{ id: 'p', state: 'upload' }])
})
