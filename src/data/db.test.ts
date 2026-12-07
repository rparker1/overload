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
