import { beforeEach, describe, expect, test } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { loadAll, replaceAll, saveProfile, saveWorkout, deleteWorkout, _resetForTests } from './db'
import { SEED_EXERCISES } from './seed'

beforeEach(() => { globalThis.indexedDB = new IDBFactory(); _resetForTests() })

const w = (id: string) => ({ id, date: '2026-12-01', sets: [] })

describe('db', () => {
  test('first load seeds exercises and has no profile', async () => {
    const d = await loadAll()
    expect(d.exercises.map((e) => e.id).sort()).toEqual(SEED_EXERCISES.map((e) => e.id).sort())
    expect(d.profile).toBeNull()
    expect(d.workouts).toEqual([])
  })
  test('saved workout comes back, deleted one does not', async () => {
    await saveWorkout(w('a'))
    await saveWorkout(w('b'))
    await deleteWorkout('a')
    expect((await loadAll()).workouts.map((x) => x.id)).toEqual(['b'])
  })
  test('profile persists', async () => {
    const p = { sex: 'male' as const, dob: '1990-01-01', weeklyTarget: 3, bodyweights: [] }
    await saveProfile(p)
    expect((await loadAll()).profile).toEqual(p)
  })
  test('exercises come back in seed order, custom ones after', async () => {
    await loadAll()
    const { saveExercise } = await import('./db')
    await saveExercise({ id: 'a-custom', name: 'A custom', type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5 })
    const ids = (await loadAll()).exercises.map((e) => e.id)
    expect(ids).toEqual([...SEED_EXERCISES.map((e) => e.id), 'a-custom'])
  })
  test('replaceAll leaves no stale workouts', async () => {
    await saveWorkout(w('old'))
    await replaceAll({ version: 1, profile: null, exercises: SEED_EXERCISES, workouts: [w('new')] })
    expect((await loadAll()).workouts.map((x) => x.id)).toEqual(['new'])
  })
})

describe('db version 2', () => {
  test('a phone with version 1 data keeps it after the upgrade', async () => {
    const { openDB } = await import('idb')
    const v1 = await openDB('overload', 1, { upgrade(d) {
      d.createObjectStore('profile'); d.createObjectStore('exercises', { keyPath: 'id' })
      d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('date', 'date')
    } })
    await v1.put('workouts', w('old'))
    v1.close()
    const d = await loadAll()
    expect(d.workouts.map((x) => x.id)).toEqual(['old'])
    expect(d.routines).toEqual([])
    expect(d.plans).toEqual([])
  })
  test('routines, plans and the session persist', async () => {
    const { saveRoutine, deleteRoutine, savePlan, deletePlan, saveSession, loadSession } = await import('./db')
    await saveRoutine({ id: 'r1', name: 'Push', items: [], repeat: [1] })
    await saveRoutine({ id: 'r2', name: 'Pull', items: [], repeat: [] })
    await deleteRoutine('r2')
    await savePlan({ date: '2026-12-08', name: 'Legs', items: [{ exerciseId: 'squat', sets: 3 }] })
    await savePlan({ date: '2026-12-09', name: '', items: [] })
    await deletePlan('2026-12-09')
    const session = { date: '2026-12-07', name: 'Push', startedAt: 1, elapsedMs: 0, runningSince: null, items: [] }
    await saveSession(session)
    const d = await loadAll()
    expect(d.routines!.map((r) => r.id)).toEqual(['r1'])
    expect(d.plans!.map((p) => p.date)).toEqual(['2026-12-08'])
    expect(await loadSession()).toEqual(session)
    await saveSession(null)
    expect(await loadSession()).toBeNull()
  })
  test('replaceAll swaps routines and plans too', async () => {
    const { saveRoutine } = await import('./db')
    await saveRoutine({ id: 'r1', name: 'Push', items: [], repeat: [1] })
    await replaceAll({ version: 1, profile: null, exercises: SEED_EXERCISES, workouts: [], routines: [{ id: 'r9', name: 'Legs', items: [], repeat: [] }], plans: [] })
    expect((await loadAll()).routines!.map((r) => r.id)).toEqual(['r9'])
  })
})

test('built-ins saved before the catalogue pick up its tags and drawings; the saved values still win', async () => {
  const { saveExercise } = await import('./db')
  await saveExercise({ id: 'barbell-row', name: 'Barbell row', type: 'weighted', repMin: 6, repMax: 10, incrementKg: 2.5, guideId: '0298' })
  const row = (await loadAll()).exercises.find((e) => e.id === 'barbell-row')!
  expect(row).toMatchObject({ repMin: 6, repMax: 10, muscle: 'back', equipment: 'barbell', images: ['wger-84.png', 'wger-90.png'] })
})
