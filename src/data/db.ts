import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { AppData, Exercise, Plan, Profile, Routine, Session, Workout } from '../domain/types'
import { SEED_EXERCISES } from './seed'
import { CATALOGUE } from './catalogue'

interface OverloadDB extends DBSchema {
  profile: { key: string; value: Profile }
  exercises: { key: string; value: Exercise }
  workouts: { key: string; value: Workout; indexes: { date: string } }
  routines: { key: string; value: Routine }
  plans: { key: string; value: Plan }
  meta: { key: string; value: Session }
}

let dbp: Promise<IDBPDatabase<OverloadDB>> | null = null
const db = () =>
  (dbp ??= openDB<OverloadDB>('overload', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('profile')
        d.createObjectStore('exercises', { keyPath: 'id' })
        d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('date', 'date')
      }
      if (oldVersion < 2) { // routines, plans and the paused session; existing stores are left untouched
        d.createObjectStore('routines', { keyPath: 'id' })
        d.createObjectStore('plans', { keyPath: 'date' })
        d.createObjectStore('meta')
      }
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
  // built-ins saved before the catalogue existed gain its tags and drawings; what was saved still wins
  exercises = exercises.map((e) => ({ ...CATALOGUE.find((c) => c.id === e.id), ...e }))
  exercises = [...exercises].sort((a, b) => seedIndex(a.id) - seedIndex(b.id) || a.name.localeCompare(b.name))
  return {
    version: 1, profile: (await d.get('profile', 'me')) ?? null, exercises, workouts: await d.getAllFromIndex('workouts', 'date'),
    routines: await d.getAll('routines'), plans: await d.getAll('plans'),
  }
}

export const loadSession = async (): Promise<Session | null> => (await (await db()).get('meta', 'session')) ?? null
export const saveSession = async (s: Session | null) => {
  const d = await db()
  await (s ? d.put('meta', s, 'session') : d.delete('meta', 'session'))
}
export const saveRoutine = async (r: Routine) => { await (await db()).put('routines', r) }
export const deleteRoutine = async (id: string) => { await (await db()).delete('routines', id) }
export const savePlan = async (p: Plan) => { await (await db()).put('plans', p) }
export const deletePlan = async (date: string) => { await (await db()).delete('plans', date) }

export const saveWorkout = async (w: Workout) => { await (await db()).put('workouts', w) }
export const deleteWorkout = async (id: string) => { await (await db()).delete('workouts', id) }
export const saveExercise = async (e: Exercise) => { await (await db()).put('exercises', e) }
export const saveProfile = async (p: Profile) => { await (await db()).put('profile', p, 'me') }

/** Replace every record in one transaction, so a failure leaves the old data intact. */
export async function replaceAll(data: AppData): Promise<void> {
  const tx = (await db()).transaction(['profile', 'exercises', 'workouts', 'routines', 'plans', 'meta'], 'readwrite')
  const [profile, exercises, workouts, routines, plans, meta] =
    [tx.objectStore('profile'), tx.objectStore('exercises'), tx.objectStore('workouts'), tx.objectStore('routines'), tx.objectStore('plans'), tx.objectStore('meta')]
  // the session points at sets of the old data, so an import ends it
  await Promise.all([profile.clear(), exercises.clear(), workouts.clear(), routines.clear(), plans.clear(), meta.clear()])
  await Promise.all([
    data.profile ? profile.put(data.profile, 'me') : Promise.resolve(),
    ...data.exercises.map((e) => exercises.put(e)),
    ...data.workouts.map((w) => workouts.put(w)),
    ...(data.routines ?? []).map((r) => routines.put(r)),
    ...(data.plans ?? []).map((p) => plans.put(p)),
  ])
  await tx.done
}

export async function requestPersist(): Promise<boolean> {
  return (await navigator.storage?.persist?.()) ?? false
}
