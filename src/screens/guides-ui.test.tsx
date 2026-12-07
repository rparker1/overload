import { beforeEach, expect, test } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { profile } from '../domain/fixtures'
import { StoreProvider } from '../state/store'
import { Settings } from './Settings'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  await db.loadAll()
  await db.saveProfile(profile)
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
