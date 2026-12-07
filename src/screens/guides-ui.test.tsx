import { beforeEach, expect, test } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile } from '../domain/fixtures'
import { StoreProvider } from '../state/store'
import { Log } from './Log'
import { Settings } from './Settings'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
})

test('the Log card opens a how-to guide with drawings and steps', async () => {
  const user = userEvent.setup()
  render(<StoreProvider><Log /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'How to do Bench press' }))
  const dialog = await screen.findByRole('dialog', { name: 'Bench Press: Barbell' })
  expect(within(dialog).getByText('Grasp the bar a little wider than shoulder width apart.')).toBeInTheDocument()
  expect(within(dialog).getAllByRole('img')).toHaveLength(2)
  expect(within(dialog).getByText(/Everkinetic/)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('exercises without a guide show no how-to button', async () => {
  const user = userEvent.setup()
  render(<StoreProvider><Log /></StoreProvider>)
  await user.click(await screen.findByRole('button', { name: 'Overhead press' }))
  expect(screen.queryByRole('button', { name: /How to do/ })).not.toBeInTheDocument()
})

test('adding an exercise can pick one from the guide library', async () => {
  const user = userEvent.setup()
  render(<StoreProvider><Settings /></StoreProvider>)
  await user.type(await screen.findByLabelText('New exercise'), 'incline')
  await user.click(await screen.findByRole('button', { name: 'Bench Press: Barbell (Incline)' }))
  await user.click(screen.getByRole('button', { name: 'Add exercise' }))
  await waitFor(async () => {
    const ex = (await db.loadAll()).exercises.find((e) => e.guideId === '0043')
    expect(ex).toMatchObject({ name: 'Bench Press: Barbell (Incline)', type: 'weighted' })
  })
})
