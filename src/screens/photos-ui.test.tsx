import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { cloud } from '../data/cloud'
import type { fakeCloud } from '../test/fakeCloud'
import { profile } from '../domain/fixtures'
import App from '../App'
import { StoreProvider } from '../state/store'
import { Photos } from './Photos'

// no canvas in the test browser: shrinking hands back fixed bytes, and fails for a file named "broken"
vi.mock('../ui/shrink', () => ({
  shrinkImage: vi.fn(async (f: File) => {
    if (f.name.startsWith('broken')) throw new Error('decode failed')
    return { bytes: new Uint8Array([1, 2, 3]).buffer, w: 1200, h: 1600 }
  }),
}))

const fc = cloud as unknown as ReturnType<typeof fakeCloud>
const ME = 'test-user'
const jpeg = (name = 'me.jpg') => new File([new Uint8Array([9])], name, { type: 'image/jpeg' })

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  localStorage.clear()
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
  await db.loadAll()
  await db.saveProfile(profile)
})

async function openBody(user: ReturnType<typeof userEvent.setup>) {
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Progress' }))
  await user.click(await screen.findByRole('button', { name: 'Body' }))
}
async function addPhoto(user: ReturnType<typeof userEvent.setup>, date: string, file = jpeg()) {
  await user.upload(await screen.findByLabelText('Add photo'), file)
  const sheet = await screen.findByRole('dialog', { name: 'New photo' })
  fireEvent.change(within(sheet).getByLabelText('Date'), { target: { value: date } })
  await user.click(within(sheet).getByRole('button', { name: 'Save photo' }))
}

test('adding a photo saves it with its date and uploads it to the account', async () => {
  const user = userEvent.setup()
  await openBody(user)
  await waitFor(() => expect(fc.server.row(ME, 'profile', 'me')).toBeDefined()) // first sync finished, so only the save can send the photo
  await addPhoto(user, '2026-12-01')
  expect(await screen.findByRole('button', { name: 'Photo from 1 Dec 2026' })).toBeInTheDocument()
  const [p] = await db.loadPhotos()
  expect(p).toMatchObject({ date: '2026-12-01', w: 1200, h: 1600 })
  await waitFor(() => expect(fc.server.file(ME, p.id)).toBeDefined())
  await waitFor(() => expect(fc.server.row(ME, 'photo', p.id)).toMatchObject({ data: p }))
})

test('photos show newest first', async () => {
  const user = userEvent.setup()
  await openBody(user)
  await addPhoto(user, '2026-11-01')
  await addPhoto(user, '2026-12-01')
  await screen.findByRole('button', { name: 'Photo from 1 Dec 2026' })
  const names = within(screen.getByRole('list', { name: 'Photos' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
  expect(names).toEqual(['Photo from 1 Dec 2026', 'Photo from 1 Nov 2026'])
})

test('a photo taken offline is kept and goes up when the phone is back online', async () => {
  const user = userEvent.setup()
  await openBody(user)
  fc.server.offline = true
  await addPhoto(user, '2026-12-01')
  await screen.findByRole('button', { name: 'Photo from 1 Dec 2026' })
  const [p] = await db.loadPhotos()
  expect(await db.photoJobs()).toEqual([{ id: p.id, state: 'upload' }])
  fc.server.offline = false
  window.dispatchEvent(new Event('online'))
  await waitFor(() => expect(fc.server.file(ME, p.id)).toBeDefined())
})

test('a photo from another phone appears and its image is downloaded', async () => {
  await fc.photos.upload(ME, 'far', new Uint8Array([4]).buffer)
  fc.server.write(ME, [{ kind: 'photo', id: 'far', updatedAt: 1, deleted: false, data: { id: 'far', date: '2026-10-05', w: 3, h: 4 } }])
  const user = userEvent.setup()
  await openBody(user)
  const tile = await screen.findByRole('button', { name: 'Photo from 5 Oct 2026' })
  await waitFor(() => expect(tile.querySelector('img')).toHaveAttribute('src', 'blob:photo'))
  expect(await db.photoBytes('far')).not.toBeNull()
})

test('a photo whose image is not in the account yet shows a placeholder', async () => {
  fc.server.write(ME, [{ kind: 'photo', id: 'far', updatedAt: 1, deleted: false, data: { id: 'far', date: '2026-10-05', w: 3, h: 4 } }])
  const user = userEvent.setup()
  await openBody(user)
  const tile = await screen.findByRole('button', { name: 'Photo from 5 Oct 2026' })
  expect(await within(tile).findByText('Not here yet')).toBeInTheDocument()
  expect(tile.querySelector('img')).toBeNull()
})

test('opening a photo shows it full size; Delete removes it here and from the account', async () => {
  const user = userEvent.setup()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  await openBody(user)
  await addPhoto(user, '2026-12-01')
  const [p] = await db.loadPhotos()
  await waitFor(() => expect(fc.server.file(ME, p.id)).toBeDefined())
  await user.click(await screen.findByRole('button', { name: 'Photo from 1 Dec 2026' }))
  const sheet = await screen.findByRole('dialog', { name: '1 December 2026' })
  expect(within(sheet).getByRole('img', { name: 'Progress photo, 1 December 2026' })).toBeInTheDocument()
  await user.click(within(sheet).getByRole('button', { name: 'Delete photo' }))
  expect(window.confirm).toHaveBeenCalledWith("Delete the photo from 1 December 2026? This can't be undone.")
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Photo from 1 Dec 2026' })).toBeNull())
  await waitFor(() => expect(fc.server.file(ME, p.id)).toBeUndefined())
  await waitFor(() => expect(fc.server.row(ME, 'photo', p.id)).toMatchObject({ deleted: true }))
})

test('a photo that cannot be read says so and saves nothing', async () => {
  const user = userEvent.setup()
  await openBody(user)
  await user.upload(await screen.findByLabelText('Add photo'), jpeg('broken.jpg'))
  expect(await screen.findByRole('alert')).toHaveTextContent("That photo couldn't be read. Try another.")
  expect(screen.queryByRole('dialog', { name: 'New photo' })).toBeNull()
  expect(await db.loadPhotos()).toEqual([])
})

test('the date of a new photo cannot be in the future', async () => {
  const user = userEvent.setup()
  await openBody(user)
  await user.upload(await screen.findByLabelText('Add photo'), jpeg())
  const sheet = await screen.findByRole('dialog', { name: 'New photo' })
  fireEvent.change(within(sheet).getByLabelText('Date'), { target: { value: '2999-01-01' } })
  expect(within(sheet).getByRole('button', { name: 'Save photo' })).toBeDisabled()
})

test('saving and deleting a photo tell the account sync there is something to send', async () => {
  const onSaved = vi.fn()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const user = userEvent.setup()
  render(<StoreProvider onSaved={onSaved}><Photos /></StoreProvider>)
  await screen.findByLabelText('Add photo')
  const before = onSaved.mock.calls.length // the store also sends once at start-up
  await addPhoto(user, '2026-12-01')
  await screen.findByRole('button', { name: 'Photo from 1 Dec 2026' })
  expect(onSaved).toHaveBeenCalledTimes(before + 1)
  await user.click(screen.getByRole('button', { name: 'Photo from 1 Dec 2026' }))
  await user.click(await screen.findByRole('button', { name: 'Delete photo' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Photo from 1 Dec 2026' })).toBeNull())
  expect(onSaved).toHaveBeenCalledTimes(before + 2)
})

const far = { kind: 'photo' as const, id: 'far', updatedAt: 1, deleted: false, data: { id: 'far', date: '2026-10-05', w: 3, h: 4 } }
const visible = () => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }

test('an upload that failed once is tried again when the app comes back to the front', async () => {
  const user = userEvent.setup()
  await openBody(user)
  const upload = vi.spyOn(fc.photos, 'upload').mockRejectedValueOnce(new Error('Internal Server Error'))
  await addPhoto(user, '2026-12-01')
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1))
  const [p] = await db.loadPhotos()
  expect(fc.server.file(ME, p.id)).toBeUndefined()
  visible()
  await waitFor(() => expect(fc.server.file(ME, p.id)).toBeDefined())
})

test('a placeholder fills in once the image reaches the account', async () => {
  fc.server.write(ME, [far])
  const user = userEvent.setup()
  await openBody(user)
  const tile = await screen.findByRole('button', { name: 'Photo from 5 Oct 2026' })
  await within(tile).findByText('Not here yet')
  await fc.photos.upload(ME, 'far', new Uint8Array([4]).buffer)
  visible()
  await waitFor(() => expect(tile.querySelector('img')).toHaveAttribute('src', 'blob:photo'))
})

test('images load only once their tile scrolls into view', async () => {
  const seen: { cb: IntersectionObserverCallback; els: Element[] }[] = []
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: IntersectionObserverCallback) { seen.push({ cb, els: [] }) }
    observe(el: Element) { seen.at(-1)!.els.push(el) }
    disconnect() {}
    unobserve() {}
  })
  await fc.photos.upload(ME, 'far', new Uint8Array([4]).buffer)
  fc.server.write(ME, [far])
  const download = vi.spyOn(fc.photos, 'download')
  const user = userEvent.setup()
  await openBody(user)
  const tile = await screen.findByRole('button', { name: 'Photo from 5 Oct 2026' })
  await new Promise((r) => setTimeout(r, 50))
  expect(download).not.toHaveBeenCalled()
  const o = seen.find((x) => x.els.some((e) => e.contains(tile) || tile.contains(e)))!
  o.cb([{ isIntersecting: true, target: o.els[0] } as unknown as IntersectionObserverEntry], {} as IntersectionObserver)
  await waitFor(() => expect(tile.querySelector('img')).toHaveAttribute('src', 'blob:photo'))
  vi.unstubAllGlobals()
})
