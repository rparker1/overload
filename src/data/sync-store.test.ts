import { beforeEach, expect, test, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import * as db from './db'
import type { Profile, RemoteRow } from '../domain/types'

let clock = 1_000
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  db._resetForTests()
  clock = 1_000
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
})

const w = (id: string, date = '2026-12-01') => ({ id, date, sets: [] })
const row = (kind: RemoteRow['kind'], id: string, data: unknown, updatedAt: number, deleted = false): RemoteRow =>
  ({ kind, id, data, updatedAt, deleted, syncedAt: '2026-12-08T10:00:00Z' })
const profile = (extra: Partial<Profile> = {}): Profile => ({ sex: 'male', dob: '1990-01-01', weeklyTarget: 3, bodyweights: [], ...extra })

test('saving a workout queues it with its data; deleting queues a tombstone', async () => {
  await db.saveWorkout(w('a'))
  expect(await db.pendingChanges()).toEqual([{ kind: 'workout', id: 'a', updatedAt: 1000, deleted: false, data: w('a') }])
  clock = 2000
  await db.deleteWorkout('a')
  expect(await db.pendingChanges()).toEqual([{ kind: 'workout', id: 'a', updatedAt: 2000, deleted: true, data: null }])
})

test('saving the same item twice leaves one queued change with the later stamp', async () => {
  await db.saveWorkout(w('a'))
  clock = 5000
  await db.saveWorkout(w('a', '2026-12-02'))
  const p = await db.pendingChanges()
  expect(p).toHaveLength(1)
  expect(p[0]).toMatchObject({ updatedAt: 5000, data: { date: '2026-12-02' } })
})

test('routines, plans (by date), exercises and the profile are queued too', async () => {
  await db.saveRoutine({ id: 'r', name: 'Push', items: [], repeat: [] })
  await db.savePlan({ date: '2026-12-09', name: 'Legs', items: [] })
  await db.saveProfile(profile())
  await db.saveExercise({ id: 'x', name: 'X', type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5 })
  expect((await db.pendingChanges()).map((c) => `${c.kind}:${c.id}`).sort()).toEqual(['exercise:x', 'plan:2026-12-09', 'profile:me', 'routine:r'])
})

test('the workout in progress is not queued', async () => {
  await db.saveSession({ date: '2026-12-08', name: '', startedAt: 0, elapsedMs: 0, runningSince: 0, items: [] })
  expect(await db.pendingChanges()).toEqual([])
})

test('clearPending keeps an entry edited after the push started', async () => {
  await db.saveWorkout(w('a')); await db.saveWorkout(w('b'))
  const sent = await db.pendingChanges()
  clock = 3000
  await db.saveWorkout(w('a', '2026-12-05'))
  await db.clearPending(sent)
  expect(await db.pendingChanges()).toMatchObject([{ id: 'a', updatedAt: 3000 }])
})

test('applyRemote: a newer remote workout replaces the local one and queues nothing', async () => {
  await db.saveWorkout(w('a')); await db.clearPending(await db.pendingChanges())
  expect(await db.applyRemote([row('workout', 'a', w('a', '2026-12-07'), 9000)])).toEqual({ changed: true })
  expect((await db.loadAll()).workouts[0].date).toBe('2026-12-07')
  expect(await db.pendingChanges()).toEqual([])
})

test('applyRemote: a newer remote edit beats an older unsent local one', async () => {
  await db.saveWorkout(w('a'))
  await db.applyRemote([row('workout', 'a', w('a', '2026-12-07'), 9000)])
  expect(await db.pendingChanges()).toEqual([])
  expect((await db.loadAll()).workouts[0].date).toBe('2026-12-07')
})

test('applyRemote: an older remote workout is ignored', async () => {
  clock = 9000
  await db.saveWorkout(w('a', '2026-12-07'))
  expect(await db.applyRemote([row('workout', 'a', w('a'), 1000)])).toEqual({ changed: false })
  expect((await db.loadAll()).workouts[0].date).toBe('2026-12-07')
})

test('applyRemote: a remote tombstone deletes locally', async () => {
  await db.saveWorkout(w('a'))
  await db.applyRemote([row('workout', 'a', null, 9000, true)])
  expect((await db.loadAll()).workouts).toEqual([])
})

test('applyRemote: plans and the profile land in their own stores', async () => {
  await db.applyRemote([row('plan', '2026-12-09', { date: '2026-12-09', name: 'Legs', items: [] }, 9000), row('routine', 'r', { id: 'r', name: 'Push', items: [], repeat: [] }, 9000)])
  const d = await db.loadAll()
  expect(d.plans?.[0].name).toBe('Legs')
  expect(d.routines?.[0].name).toBe('Push')
})

test('applyRemote: profiles combine bodyweights by date and take other fields from the newer copy, and the merged result is queued if it differs from the remote', async () => {
  await db.saveProfile(profile({ weeklyTarget: 4, bodyweights: [{ date: '2026-12-01', kg: 80 }, { date: '2026-12-03', kg: 79 }] }))
  const remote = profile({ weeklyTarget: 5, bodyweights: [{ date: '2026-12-01', kg: 81 }, { date: '2026-12-02', kg: 80.5 }] })
  await db.applyRemote([row('profile', 'me', remote, 9000)])
  const p = (await db.loadAll()).profile!
  expect(p.weeklyTarget).toBe(5)
  expect(p.bodyweights).toEqual([{ date: '2026-12-01', kg: 81 }, { date: '2026-12-02', kg: 80.5 }, { date: '2026-12-03', kg: 79 }])
  const queued = await db.pendingChanges()
  expect(queued).toHaveLength(1)
  expect(queued[0].updatedAt).toBeGreaterThan(9000)
})

test('built-in exercises seeded on a fresh phone carry the oldest stamp, so any account copy wins', async () => {
  await db.loadAll()
  await db.queueEverything()
  const squat = (await db.pendingChanges()).find((c) => c.id === 'squat')!
  expect(squat.updatedAt).toBe(1)
  await db.applyRemote([row('exercise', 'squat', { ...(squat.data as object), restSeconds: 240 }, 500)])
  expect((await db.loadAll()).exercises.find((e) => e.id === 'squat')?.restSeconds).toBe(240)
})

test('queueEverything queues every exercise, workout, routine, plan and the profile', async () => {
  await db.saveWorkout(w('a')); await db.saveRoutine({ id: 'r', name: 'P', items: [], repeat: [] })
  await db.savePlan({ date: '2026-12-09', name: '', items: [] }); await db.saveProfile(profile())
  await db.clearPending(await db.pendingChanges())
  await db.queueEverything()
  const keys = (await db.pendingChanges()).map((c) => `${c.kind}:${c.id}`)
  for (const k of ['workout:a', 'routine:r', 'plan:2026-12-09', 'profile:me', 'exercise:squat']) expect(keys).toContain(k)
})

test('mergeBackup adds and updates without deleting anything already there', async () => {
  await db.saveWorkout(w('keep')); await db.saveWorkout(w('old'))
  const d = await db.loadAll()
  await db.mergeBackup({ ...d, workouts: [w('old', '2026-12-04'), w('new')] })
  const ids = (await db.loadAll()).workouts.map((x) => `${x.id}@${x.date}`).sort()
  expect(ids).toEqual(['keep@2026-12-01', 'new@2026-12-01', 'old@2026-12-04'])
  expect((await db.pendingChanges()).map((c) => c.id)).toEqual(expect.arrayContaining(['new', 'old']))
})

test('sync meta is kept, and clearAllLocal empties everything', async () => {
  await db.setSyncMeta('owner', 'u1'); await db.saveWorkout(w('a'))
  expect(await db.getSyncMeta('owner')).toBe('u1')
  await db.clearAllLocal()
  expect(await db.getSyncMeta('owner')).toBeNull()
  expect(await db.pendingChanges()).toEqual([])
  expect((await db.loadAll()).workouts).toEqual([])
})

test('a version-2 database opens as version 3 with its data intact', async () => {
  const old = await openDB('overload', 2, { upgrade(d) {
    d.createObjectStore('profile'); d.createObjectStore('exercises', { keyPath: 'id' })
    d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('date', 'date')
    d.createObjectStore('routines', { keyPath: 'id' }); d.createObjectStore('plans', { keyPath: 'date' }); d.createObjectStore('meta')
  } })
  await old.put('workouts', w('legacy')); old.close()
  expect((await db.loadAll()).workouts.map((x) => x.id)).toEqual(['legacy'])
  await db.queueEverything()
  expect((await db.pendingChanges()).some((c) => c.id === 'legacy')).toBe(true)
})

test('an edit on a phone with a slow clock still stamps later than the copy it edits', async () => {
  clock = 1000
  await db.applyRemote([row('workout', 'a', w('a'), 9000)])
  await db.saveWorkout(w('a', '2026-12-05'))
  expect((await db.pendingChanges())[0].updatedAt).toBe(9001)
})

test('loaded-lift history is rounded to the plate step once, and only changed workouts are queued', async () => {
  const { SEED_EXERCISES } = await import('./seed')
  const pu = SEED_EXERCISES.find((e) => e.addBodyweight)!
  await db.loadAll()
  const set = (id: string, kg: number) => ({ id, exerciseId: pu.id, kg, reps: 8, done: true, warmup: false })
  await db.saveWorkout({ id: 'odd', date: '2026-12-01', sets: [set('a', 12.7), { ...set('b', 101.3), exerciseId: 'squat' }] })
  await db.saveWorkout({ id: 'even', date: '2026-12-02', sets: [set('c', 10)] })
  await db.clearPending(await db.pendingChanges())
  await db.roundLoadedSets()
  const odd = (await db.loadAll()).workouts.find((w) => w.id === 'odd')!
  expect(odd.sets.map((s) => s.kg)).toEqual([Math.round(12.7 / pu.incrementKg) * pu.incrementKg, 101.3])
  expect((await db.pendingChanges()).map((c) => c.id)).toEqual(['odd'])
})

const photo = (id: string, date = '2026-12-01') => ({ id, date, w: 1200, h: 1600 })
const bytes = (n: number) => new Uint8Array([n, n, n]).buffer

test('saving a photo queues its record and an upload; the bytes stay on the phone', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  expect(await db.pendingChanges()).toEqual([{ kind: 'photo', id: 'p', updatedAt: 1000, deleted: false, data: photo('p') }])
  expect(await db.photoJobs()).toEqual([{ id: 'p', state: 'upload' }])
  expect(new Uint8Array((await db.photoBytes('p'))!)).toEqual(new Uint8Array([7, 7, 7]))
})

test('photos load newest date first', async () => {
  await db.savePhoto(photo('a', '2026-11-01'), bytes(1))
  await db.savePhoto(photo('b', '2026-12-01'), bytes(2))
  expect((await db.loadPhotos()).map((p) => p.id)).toEqual(['b', 'a'])
})

test('deleting a photo queues a tombstone and a delete, and forgets the bytes', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  await db.photoJobDone('p', 'upload')
  clock = 2000
  await db.deletePhoto('p')
  expect(await db.pendingChanges()).toEqual([{ kind: 'photo', id: 'p', updatedAt: 2000, deleted: true, data: null }])
  expect(await db.photoJobs()).toEqual([{ id: 'p', state: 'delete' }])
  expect(await db.photoBytes('p')).toBeNull()
  expect(await db.loadPhotos()).toEqual([])
})

test('a photo deleted before it was uploaded still asks the account to remove it, in case the upload landed', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  await db.deletePhoto('p')
  expect(await db.photoJobs()).toEqual([{ id: 'p', state: 'delete' }])
})

test('photoJobDone leaves cached bytes but clears the job', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  await db.photoJobDone('p', 'upload')
  expect(await db.photoJobs()).toEqual([])
  expect(await db.photoBytes('p')).not.toBeNull()
})

test('a photo from another device lands in loadPhotos without bytes until cached', async () => {
  await db.applyRemote([row('photo', 'p', photo('p'), 500)])
  expect(await db.loadPhotos()).toEqual([photo('p')])
  expect(await db.photoBytes('p')).toBeNull()
  await db.cachePhoto('p', bytes(9))
  expect(await db.photoBytes('p')).not.toBeNull()
  expect(await db.photoJobs()).toEqual([])
})

test('a remote photo tombstone removes the record and its cached bytes', async () => {
  await db.applyRemote([row('photo', 'p', photo('p'), 500)])
  await db.cachePhoto('p', bytes(9))
  await db.applyRemote([row('photo', 'p', null, 600, true)])
  expect(await db.loadPhotos()).toEqual([])
  expect(await db.photoBytes('p')).toBeNull()
})

test('queueEverything includes photos, and clearAllLocal clears photos and their bytes', async () => {
  await db.savePhoto(photo('p'), bytes(7))
  await db.clearPending(await db.pendingChanges())
  await db.queueEverything()
  expect((await db.pendingChanges()).some((c) => c.kind === 'photo' && c.id === 'p')).toBe(true)
  await db.clearAllLocal()
  expect(await db.loadPhotos()).toEqual([])
  expect(await db.photoBytes('p')).toBeNull()
  expect(await db.photoJobs()).toEqual([])
})
