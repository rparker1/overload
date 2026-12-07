import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { AppData, Exercise, Profile, Workout } from '../domain/types'
import { SEED_EXERCISES } from './seed'

interface OverloadDB extends DBSchema {
  profile: { key: string; value: Profile }
  exercises: { key: string; value: Exercise }
  workouts: { key: string; value: Workout; indexes: { date: string } }
}

let dbp: Promise<IDBPDatabase<OverloadDB>> | null = null
const db = () =>
  (dbp ??= openDB<OverloadDB>('overload', 1, {
    upgrade(d) {
      d.createObjectStore('profile')
      d.createObjectStore('exercises', { keyPath: 'id' })
      d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('date', 'date')
    },
  }))

export function _resetForTests() { dbp = null }

export async function loadAll(): Promise<AppData> {
  const d = await db()
  let exercises = await d.getAll('exercises')
  if (!exercises.length) {
    const tx = d.transaction('exercises', 'readwrite')
    await Promise.all([...SEED_EXERCISES.map((e) => tx.store.put(e)), tx.done])
    exercises = SEED_EXERCISES
  }
  const seedIndex = (id: string) => { const i = SEED_EXERCISES.findIndex((e) => e.id === id); return i < 0 ? SEED_EXERCISES.length : i }
  exercises = [...exercises].sort((a, b) => seedIndex(a.id) - seedIndex(b.id) || a.name.localeCompare(b.name))
  return { version: 1, profile: (await d.get('profile', 'me')) ?? null, exercises, workouts: await d.getAllFromIndex('workouts', 'date') }
}

export const saveWorkout = async (w: Workout) => { await (await db()).put('workouts', w) }
export const deleteWorkout = async (id: string) => { await (await db()).delete('workouts', id) }
export const saveExercise = async (e: Exercise) => { await (await db()).put('exercises', e) }
export const saveProfile = async (p: Profile) => { await (await db()).put('profile', p, 'me') }

/** Replace every record in one transaction, so a failure leaves the old data intact. */
export async function replaceAll(data: AppData): Promise<void> {
  const tx = (await db()).transaction(['profile', 'exercises', 'workouts'], 'readwrite')
  const [profile, exercises, workouts] = [tx.objectStore('profile'), tx.objectStore('exercises'), tx.objectStore('workouts')]
  await Promise.all([profile.clear(), exercises.clear(), workouts.clear()])
  await Promise.all([
    data.profile ? profile.put(data.profile, 'me') : Promise.resolve(),
    ...data.exercises.map((e) => exercises.put(e)),
    ...data.workouts.map((w) => workouts.put(w)),
  ])
  await tx.done
}

export async function requestPersist(): Promise<boolean> {
  return (await navigator.storage?.persist?.()) ?? false
}
