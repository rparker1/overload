import { beforeEach, expect, test } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile } from '../domain/fixtures'
import { StoreProvider, todayLocal } from '../state/store'
import { Workout } from './Workout'
import { WorkoutMode } from './WorkoutMode'
import { Settings } from './Settings'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})

const openRoutine = async (user: ReturnType<typeof userEvent.setup>) => {
  render(<StoreProvider><Workout /><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'New routine' }))
  return screen.findByRole('dialog', { name: 'New routine' })
}
const openPicker = async (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement) => {
  await user.click(within(sheet).getByRole('button', { name: 'Add an exercise' }))
  return screen.findByRole('dialog', { name: 'Add an exercise' })
}

test('filters by body part and equipment, ticks several, adds them together', async () => {
  const user = userEvent.setup()
  const sheet = await openRoutine(user)
  let picker = await openPicker(user, sheet)
  await user.click(within(within(picker).getByRole('group', { name: 'Body part' })).getByRole('button', { name: 'Back' }))
  await user.click(within(within(picker).getByRole('group', { name: 'Equipment' })).getByRole('button', { name: 'Cable' }))
  expect(within(picker).queryByRole('button', { name: 'Squat' })).not.toBeInTheDocument()
  await user.click(within(picker).getByRole('button', { name: 'Lat pulldown' }))
  await user.click(within(picker).getByRole('button', { name: 'Seated cable row' }))
  await user.click(within(picker).getByRole('button', { name: 'Add 2 exercises' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add an exercise' })).not.toBeInTheDocument())
  expect(within(sheet).getByLabelText('Lat pulldown sets')).toBeInTheDocument()
  expect(within(sheet).getByLabelText('Seated cable row sets')).toBeInTheDocument()
  picker = await openPicker(user, sheet)
  expect(within(picker).getByRole('button', { name: 'Lat pulldown' })).toBeDisabled()
  await waitFor(async () => expect((await db.loadAll()).exercises.map((e) => e.id)).toContain('lat-pulldown'))
})

test('search finds words in any order, and offers to create what it cannot find', async () => {
  const user = userEvent.setup()
  const sheet = await openRoutine(user)
  const picker = await openPicker(user, sheet)
  await user.type(within(picker).getByLabelText('Search exercises'), 'curl ham')
  expect(within(picker).getByRole('button', { name: 'Hammer curl' })).toBeInTheDocument()
  expect(within(picker).queryByRole('button', { name: 'Barbell curl' })).not.toBeInTheDocument()
  await user.clear(within(picker).getByLabelText('Search exercises'))
  await user.type(within(picker).getByLabelText('Search exercises'), 'landmine press')
  await user.click(within(picker).getByRole('button', { name: 'Create "landmine press"' }))
  const form = await screen.findByRole('dialog', { name: 'Create exercise' })
  expect(within(form).getByLabelText('Name')).toHaveValue('landmine press')
})

test('a new exercise cannot reuse a built-in name, and a custom distance exercise joins the routine', async () => {
  const user = userEvent.setup()
  const sheet = await openRoutine(user)
  const picker = await openPicker(user, sheet)
  await user.click(within(picker).getByRole('button', { name: 'Create exercise' }))
  let form = await screen.findByRole('dialog', { name: 'Create exercise' })
  await user.type(within(form).getByLabelText('Name'), 'Lat pulldown')
  await user.click(within(form).getByRole('button', { name: 'Create and add' }))
  expect(within(form).getByText('Lat pulldown already exists.')).toBeInTheDocument()
  await user.clear(within(form).getByLabelText('Name'))
  await user.type(within(form).getByLabelText('Name'), 'Sled push')
  await user.click(within(form).getByRole('button', { name: /Distance and time/ }))
  await user.click(within(within(form).getByRole('group', { name: 'Body part' })).getByRole('button', { name: 'Legs' }))
  await user.click(within(form).getByRole('button', { name: 'Create and add' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Create exercise' })).not.toBeInTheDocument())
  expect(within(sheet).getByLabelText('Sled push sets')).toBeInTheDocument()
  expect(within(sheet).getByLabelText('Sled push distance (km)')).toBeInTheDocument()
  await waitFor(async () => expect((await db.loadAll()).exercises.find((e) => e.id === 'sled-push')).toMatchObject({ type: 'distance', muscle: 'quads' }))
})

test('in a live workout one tap adds the exercise and closes the picker', async () => {
  await db.saveSession({ date: todayLocal(), name: '', startedAt: Date.now(), elapsedMs: 0, runningSince: Date.now(), items: [] })
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Add an exercise' }))
  const picker = await screen.findByRole('dialog', { name: 'Add an exercise' })
  await user.click(within(picker).getByRole('button', { name: 'Face pull' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add an exercise' })).not.toBeInTheDocument())
  expect(await screen.findByLabelText('Face pull set 1 weight (kg)')).toBeInTheDocument()
})

test('Settings creates an exercise linked to a guide drawing', async () => {
  const user = userEvent.setup()
  render(<StoreProvider><Settings /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Create exercise' }))
  const form = await screen.findByRole('dialog', { name: 'Create exercise' })
  await user.type(within(form).getByLabelText('Find a drawing'), 'incline')
  await user.click(await within(form).findByRole('button', { name: 'Bench Press: Barbell (Incline)' }))
  expect(within(form).getByLabelText('Name')).toHaveValue('Bench Press: Barbell (Incline)')
  await user.click(within(form).getByRole('button', { name: 'Create exercise' }))
  await waitFor(async () => expect((await db.loadAll()).exercises.find((e) => e.guideId === '0043')).toMatchObject({ type: 'weighted', muscle: 'chest' }))
})

test('typing in the live-workout picker keeps focus while the clock ticks', async () => {
  await db.saveSession({ date: todayLocal(), name: '', startedAt: Date.now(), elapsedMs: 0, runningSince: Date.now(), items: [] })
  const user = userEvent.setup()
  render(<StoreProvider><WorkoutMode /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Add an exercise' }))
  const search = within(await screen.findByRole('dialog', { name: 'Add an exercise' })).getByLabelText('Search exercises')
  await user.click(search)
  await new Promise((r) => setTimeout(r, 1300))
  expect(search).toHaveFocus()
})

test('creating an exercise keeps the ones already ticked', async () => {
  const user = userEvent.setup()
  const sheet = await openRoutine(user)
  const picker = await openPicker(user, sheet)
  await user.click(within(picker).getByRole('button', { name: 'Lat pulldown' }))
  await user.click(within(picker).getByRole('button', { name: 'Create exercise' }))
  const form = await screen.findByRole('dialog', { name: 'Create exercise' })
  await user.type(within(form).getByLabelText('Name'), 'Sled push')
  await user.click(within(form).getByRole('button', { name: 'Create and add' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add an exercise' })).not.toBeInTheDocument())
  expect(within(sheet).getByLabelText('Lat pulldown sets')).toBeInTheDocument()
  expect(within(sheet).getByLabelText('Sled push sets')).toBeInTheDocument()
})

test('equipment added in Settings is offered when creating and filtering; removed kit goes from the filters', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<StoreProvider><Settings /></StoreProvider>)
  const kit = await screen.findByRole('list', { name: 'Your equipment' })
  await user.type(screen.getByLabelText('Equipment name'), 'Smith machine{Enter}')
  expect(await within(kit).findByText('Smith machine')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Equipment name'), 'smith MACHINE{Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent('already on the list')
  await user.click(within(kit).getByRole('button', { name: 'Remove Kettlebell' }))
  await waitFor(async () => expect((await db.loadAll()).profile?.equipment).toContain('Smith machine'))
  expect((await db.loadAll()).profile?.equipment).not.toContain('kettlebell')
  unmount()

  const sheet = await openRoutine(user)
  let picker = await openPicker(user, sheet)
  expect(within(within(picker).getByRole('group', { name: 'Equipment' })).queryByRole('button', { name: 'Kettlebell' })).not.toBeInTheDocument()
  await user.click(within(picker).getByRole('button', { name: 'Create exercise' }))
  const form = await screen.findByRole('dialog', { name: 'Create exercise' })
  await user.type(within(form).getByLabelText('Name'), 'Smith squat')
  await user.click(within(within(form).getByRole('group', { name: 'Equipment' })).getByRole('button', { name: 'Smith machine' }))
  await user.click(within(form).getByRole('button', { name: 'Create and add' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add an exercise' })).not.toBeInTheDocument())
  picker = await openPicker(user, sheet)
  await user.click(within(within(picker).getByRole('group', { name: 'Equipment' })).getByRole('button', { name: 'Smith machine' }))
  expect(within(picker).getByRole('button', { name: 'Smith squat' })).toBeInTheDocument()
  expect(within(picker).queryByRole('button', { name: 'Squat' })).not.toBeInTheDocument()
})

test('the picker stays full height so its search results sit above the keyboard', async () => {
  const user = userEvent.setup()
  const sheet = await openRoutine(user)
  const picker = await openPicker(user, sheet)
  expect(picker).toHaveClass('sheet-tall')
  expect(sheet).not.toHaveClass('sheet-tall')
})
