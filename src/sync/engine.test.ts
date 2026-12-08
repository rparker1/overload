import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import * as db from '../data/db'
import { OwnerConflict, createSync } from './engine'
import { fakeCloud } from '../test/fakeCloud'

const w = (id: string, date = '2026-12-01') => ({ id, date, sets: [] })
const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { value: v, configurable: true })
let stopAll: (() => void)[] = []

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  setOnline(true)
})
afterEach(() => { stopAll.forEach((s) => s()); stopAll = []; vi.useRealTimers() })

const signedIn = (id = 'u1') => fakeCloud({ user: { id, email: `${id}@example.com`, username: id } })
function boot(cloud = signedIn(), userId = 'u1') {
  const onApplied = vi.fn()
  const sync = createSync({ remote: cloud.remote, userId, onApplied })
  stopAll.push(sync.stop)
  return { ...cloud, sync, onApplied }
}
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 2000, interval: 20 })

test('first start with unowned local data uploads everything and records the owner', async () => {
  await db.saveWorkout(w('a'))
  const { sync, server } = boot()
  await sync.start()
  await until(() => expect(server.row('u1', 'workout', 'a')).toBeTruthy())
  expect(server.row('u1', 'exercise', 'squat')?.updatedAt).toBe(1)
  expect(await db.getSyncMeta('owner')).toBe('u1')
  expect(sync.status()).toEqual({ state: 'synced', waiting: 0 })
})

test("start as a different account clears local data, then pulls that account's rows", async () => {
  await db.setSyncMeta('owner', 'someone-else'); await db.saveWorkout(w('theirs'))
  await db.clearPending(await db.pendingChanges()) // the last account's changes all reached it
  const cloud = signedIn()
  cloud.server.write('u1', [{ kind: 'workout', id: 'mine', updatedAt: 5, deleted: false, data: w('mine') }])
  const { sync, server } = boot(cloud)
  await sync.start()
  expect((await db.loadAll()).workouts.map((x) => x.id)).toEqual(['mine'])
  expect(server.row('u1', 'workout', 'theirs')).toBeUndefined()
  expect(await db.getSyncMeta('owner')).toBe('u1')
})

test('a save is pushed 300 ms after nudge', async () => {
  const { sync, server } = boot()
  await sync.start()
  await db.saveWorkout(w('b')); sync.nudge()
  await vi.advanceTimersByTimeAsync(250)
  expect(server.row('u1', 'workout', 'b')).toBeUndefined()
  await vi.advanceTimersByTimeAsync(100)
  await until(() => expect(server.row('u1', 'workout', 'b')).toBeTruthy())
})

test('offline: the change stays queued, status is offline with waiting 1, and it is pushed when online fires', async () => {
  const { sync, server } = boot()
  await sync.start()
  server.offline = true; setOnline(false)
  await db.saveWorkout(w('c'))
  expect(await sync.flush()).toBe(false)
  expect(sync.status()).toEqual({ state: 'offline', waiting: 1 })
  server.offline = false; setOnline(true)
  window.dispatchEvent(new Event('online'))
  await until(() => expect(server.row('u1', 'workout', 'c')).toBeTruthy())
  await until(() => expect(sync.status()).toEqual({ state: 'synced', waiting: 0 }))
})

test('a failed push retries on the 30 s timer and on becoming visible', async () => {
  const { sync, server } = boot()
  await sync.start()
  server.offline = true
  await db.saveWorkout(w('d'))
  await sync.flush()
  expect(sync.status().state).toBe('error')
  server.offline = false
  await vi.advanceTimersByTimeAsync(30_000)
  await until(() => expect(server.row('u1', 'workout', 'd')).toBeTruthy())

  server.offline = true
  await db.saveWorkout(w('e'))
  await sync.flush()
  server.offline = false
  document.dispatchEvent(new Event('visibilitychange'))
  await until(() => expect(server.row('u1', 'workout', 'e')).toBeTruthy())
})

test('rows from the live subscription are applied and onApplied is called', async () => {
  const { sync, server, onApplied } = boot()
  await sync.start()
  onApplied.mockClear()
  server.write('u1', [{ kind: 'workout', id: 'live', updatedAt: Date.now() + 1000, deleted: false, data: w('live') }])
  await until(() => expect(onApplied).toHaveBeenCalled())
  expect((await db.loadAll()).workouts.some((x) => x.id === 'live')).toBe(true)
})

test('two devices: device B\'s later edit wins on device A, and A does not push it back', async () => {
  const { sync, server } = boot()
  await db.saveWorkout(w('shared'))
  await sync.start()
  await until(() => expect(server.row('u1', 'workout', 'shared')).toBeTruthy())
  const later = server.row('u1', 'workout', 'shared')!.updatedAt + 5000
  server.write('u1', [{ kind: 'workout', id: 'shared', updatedAt: later, deleted: false, data: w('shared', '2026-12-09') }])
  await until(async () => expect((await db.loadAll()).workouts[0].date).toBe('2026-12-09'))
  const writes = server.writes
  expect(await sync.flush()).toBe(true)
  await vi.advanceTimersByTimeAsync(1000)
  expect(server.writes).toBe(writes)
  expect(await db.pendingChanges()).toEqual([])
})

test('flush resolves true once the server has every change', async () => {
  const { sync, server } = boot()
  await sync.start()
  await db.saveWorkout(w('f')); await db.saveRoutine({ id: 'r', name: 'Push', items: [], repeat: [] })
  expect(await sync.flush()).toBe(true)
  expect(server.row('u1', 'workout', 'f')).toBeTruthy()
  expect(server.row('u1', 'routine', 'r')).toBeTruthy()
})

test('records that arrive after stop are not written to the phone', async () => {
  const cloud = signedIn()
  const { sync, server } = boot(cloud)
  const release = server.hold()
  void sync.start().catch(() => {})
  server.write('u1', [{ kind: 'workout', id: 'late', updatedAt: 5, deleted: false, data: w('late') }])
  await vi.advanceTimersByTimeAsync(0)
  const stopped = sync.stop()
  release()
  await stopped
  expect((await db.loadAll()).workouts).toEqual([])
})

test('another account cannot take over a phone holding unsynced changes', async () => {
  await db.setSyncMeta('owner', 'someone-else'); await db.saveWorkout(w('unsent'))
  const { sync } = boot()
  await expect(sync.start()).rejects.toThrow(OwnerConflict)
  expect((await db.loadAll()).workouts.map((x) => x.id)).toEqual(['unsent'])
  expect(await db.getSyncMeta('owner')).toBe('someone-else')
})

test('a photo still waiting to upload also stops another account taking over the phone', async () => {
  await db.setSyncMeta('owner', 'someone-else')
  await db.savePhoto({ id: 'p', date: '2026-12-01', w: 3, h: 4 }, new Uint8Array([1]).buffer)
  await db.clearPending(await db.pendingChanges()) // the details went up; only the image is waiting
  const { sync } = boot()
  await expect(sync.start()).rejects.toThrow(OwnerConflict)
  expect(await db.photoBytes('p')).not.toBeNull()
})
