import { beforeEach, expect, test } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { fakeCloud } from '../test/fakeCloud'
import { drainPhotos, photoImage } from './photos'

const U = { id: 'u1', email: 'a@b.co', username: 'a' }
let fc: ReturnType<typeof fakeCloud>
beforeEach(() => { globalThis.indexedDB = new IDBFactory(); db._resetForTests(); fc = fakeCloud({ user: U }) })

const photo = (id: string) => ({ id, date: '2026-12-01', w: 3, h: 4 })
const bytes = (n: number) => new Uint8Array([n]).buffer
const view = (b: ArrayBuffer | null | undefined) => (b ? [...new Uint8Array(b)] : b)

test('drainPhotos uploads waiting images to the account and clears their jobs', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  await drainPhotos(fc.photos, 'u1')
  expect(view(fc.server.file('u1', 'p'))).toEqual([7])
  expect(await db.photoJobs()).toEqual([])
})

test('drainPhotos removes deleted photos from the account', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  await drainPhotos(fc.photos, 'u1')
  await db.deletePhoto('p')
  await drainPhotos(fc.photos, 'u1')
  expect(fc.server.file('u1', 'p')).toBeUndefined()
  expect(await db.photoJobs()).toEqual([])
})

test('offline or signed out, jobs are kept and sent on a later drain', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  fc.server.offline = true
  await drainPhotos(fc.photos, 'u1')
  fc.server.offline = false
  fc.server.setUser(null)
  await drainPhotos(fc.photos, 'u1')
  expect(await db.photoJobs()).toEqual([{ id: 'p', state: 'upload' }])
  fc.server.setUser(U)
  await drainPhotos(fc.photos, 'u1')
  expect(view(fc.server.file('u1', 'p'))).toEqual([7])
})

test('a drain asked for while one is running runs again afterwards, so nothing saved meanwhile is left waiting', async () => {
  await db.savePhoto(photo('a'), bytes(1))
  const first = drainPhotos(fc.photos, 'u1')
  await db.savePhoto(photo('b'), bytes(2))
  await Promise.all([first, drainPhotos(fc.photos, 'u1')])
  expect(view(fc.server.file('u1', 'b'))).toEqual([2])
  expect(await db.photoJobs()).toEqual([])
})

test('photoImage gives the copy on the phone, else downloads it from the account and keeps it', async () => {
  await fc.photos.upload('u1', 'p', bytes(5))
  await db.applyRemote([{ kind: 'photo', id: 'p', data: photo('p'), updatedAt: 1, deleted: false, syncedAt: 'x' }])
  expect(view(await photoImage(fc.photos, 'u1', 'p'))).toEqual([5])
  fc.server.offline = true
  expect(view(await photoImage(fc.photos, 'u1', 'p'))).toEqual([5])
})

test('photoImage gives null when the file is not in the account yet, or the phone is offline', async () => {
  expect(await photoImage(fc.photos, 'u1', 'missing')).toBeNull()
  await fc.photos.upload('u1', 'p', bytes(5))
  fc.server.offline = true
  expect(await photoImage(fc.photos, 'u1', 'p')).toBeNull()
})

test('nobody else can read, write or remove your photo files', async () => {
  await fc.photos.upload('u1', 'p', bytes(5))
  fc.server.setUser({ id: 'u2', email: 'b@b.co', username: 'b' })
  await expect(fc.photos.download('u1', 'p')).rejects.toThrow()
  await expect(fc.photos.upload('u1', 'q', bytes(1))).rejects.toThrow()
  await expect(fc.photos.remove('u1', 'p')).rejects.toThrow()
  expect(view(fc.server.file('u1', 'p'))).toEqual([5])
})

test('deleting the account removes its photo files', async () => {
  await fc.photos.upload('u1', 'p', bytes(5))
  await fc.auth.deleteAccount()
  expect(fc.server.file('u1', 'p')).toBeUndefined()
})
