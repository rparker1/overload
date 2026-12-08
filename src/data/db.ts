import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb'
import type { AppData, Change, Exercise, Kind, Plan, Profile, RemoteRow, Routine, Session, Workout } from '../domain/types'
import { SEED_EXERCISES } from './seed'
import { CATALOGUE } from './catalogue'

interface OverloadDB extends DBSchema {
  profile: { key: string; value: Profile }
  exercises: { key: string; value: Exercise }
  workouts: { key: string; value: Workout; indexes: { date: string } }
  routines: { key: string; value: Routine }
  plans: { key: string; value: Plan }
  meta: { key: string; value: Session }
  outbox: { key: string; value: Change }
  stamps: { key: string; value: number }
  sync: { key: string; value: string }
}

let dbp: Promise<IDBPDatabase<OverloadDB>> | null = null
const db = () =>
  (dbp ??= openDB<OverloadDB>('overload', 3, {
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
      if (oldVersion < 3) { // the change queue, each record's last-edit time, and sync bookkeeping
        d.createObjectStore('outbox')
        d.createObjectStore('stamps')
        d.createObjectStore('sync')
      }
    },
  }))

export function _resetForTests() { dbp = null }

export async function loadAll(): Promise<AppData> {
  const d = await db()
  await seedIfEmpty(d)
  let exercises = await d.getAll('exercises')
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
export const saveRoutine = (r: Routine) => write('routine', r.id, r)
export const deleteRoutine = (id: string) => write('routine', id, null)
export const savePlan = (p: Plan) => write('plan', p.date, p)
export const deletePlan = (date: string) => write('plan', date, null)

export const saveWorkout = (w: Workout) => write('workout', w.id, w)
export const deleteWorkout = (id: string) => write('workout', id, null)
export const saveExercise = (e: Exercise) => write('exercise', e.id, e)
export const saveProfile = (p: Profile) => write('profile', 'me', p)

// ---- sync bookkeeping: every save stamps the record and queues it, in the same transaction ----

const STORE = { exercise: 'exercises', workout: 'workouts', routine: 'routines', plan: 'plans', profile: 'profile' } as const
type Synced = keyof typeof STORE
type Name = StoreNames<OverloadDB>
const ALL: Name[] = ['profile', 'exercises', 'workouts', 'routines', 'plans', 'meta', 'outbox', 'stamps', 'sync']
const SYNCED: Name[] = [...Object.values(STORE), 'outbox', 'stamps']
type Tx = IDBPTransaction<OverloadDB, Name[], 'readwrite'>
interface Raw { get(k: string): Promise<unknown>; getAll(): Promise<unknown[]>; put(v: unknown, k?: string): Promise<unknown>; delete(k: string): Promise<void>; clear(): Promise<void> }
const os = (tx: Tx, n: Name) => tx.objectStore(n) as unknown as Raw
const keyOf = (kind: Kind, id: string) => `${kind}:${id}`
const isSynced = (k: Kind): k is Synced => k in STORE

function putRecord(tx: Tx, kind: Synced, id: string, data: unknown | null) {
  const s = os(tx, STORE[kind]), k = kind === 'profile' ? 'me' : id
  if (data === null) return s.delete(k)
  return kind === 'profile' ? s.put(data, 'me') : s.put(data)
}
function track(tx: Tx, kind: Synced, id: string, data: unknown | null, at = Date.now()) {
  const change: Change = { kind, id, updatedAt: at, deleted: data === null, data }
  return Promise.all([os(tx, 'outbox').put(change, keyOf(kind, id)), os(tx, 'stamps').put(at, keyOf(kind, id))])
}
async function write(kind: Synced, id: string, data: unknown | null) {
  const tx = (await db()).transaction(SYNCED, 'readwrite')
  await Promise.all([putRecord(tx, kind, id, data), track(tx, kind, id, data), tx.done])
}

/** Built-ins go in with the oldest possible stamp, so any copy the account already has wins. */
async function seedIfEmpty(d: IDBPDatabase<OverloadDB>) {
  if (await d.count('exercises')) return
  const tx = d.transaction(['exercises', 'stamps'], 'readwrite')
  await Promise.all([...SEED_EXERCISES.flatMap((e) => [tx.objectStore('exercises').put(e), tx.objectStore('stamps').put(1, keyOf('exercise', e.id))]), tx.done])
}

const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))

function unionBy<T>(older: T[] = [], newer: T[] = [], key: (x: T) => string): T[] {
  const m = new Map(older.map((x) => [key(x), x]))
  for (const x of newer) m.set(key(x), x)
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, x]) => x)
}
/** Fields come from the newer copy; bodyweights and measurements are combined by date, the newer copy winning a clash. */
function mergeProfiles(older: Profile, newer: Profile): Profile {
  const p: Profile = { ...older, ...newer, bodyweights: unionBy(older.bodyweights, newer.bodyweights, (b) => b.date) }
  if (older.measurements || newer.measurements) p.measurements = unionBy(older.measurements, newer.measurements, (m) => `${m.date}:${m.key}`)
  return p
}

export const pendingChanges = async (): Promise<Change[]> => (await db()).getAll('outbox')

/** Drop what was pushed, but keep any entry edited again since the push began. */
export async function clearPending(sent: Change[]) {
  const tx = (await db()).transaction('outbox', 'readwrite')
  await Promise.all(sent.map(async (c) => {
    const now = await tx.store.get(keyOf(c.kind, c.id))
    if (now?.updatedAt === c.updatedAt) await tx.store.delete(keyOf(c.kind, c.id))
  }))
  await tx.done
}

/** Apply records from the account; the newer edit wins item by item. */
export async function applyRemote(rows: RemoteRow[]): Promise<{ changed: boolean }> {
  const tx = (await db()).transaction(SYNCED, 'readwrite')
  const stamps = os(tx, 'stamps'), outbox = os(tx, 'outbox')
  let changed = false
  for (const r of rows) {
    if (!isSynced(r.kind)) continue // photos arrive in a later release
    const key = keyOf(r.kind, r.id), mine = ((await stamps.get(key)) as number | undefined) ?? 0
    const local = r.kind === 'profile' && !r.deleted ? (await os(tx, 'profile').get('me')) as Profile | undefined : undefined
    if (local) {
      const remote = r.data as Profile, localNewer = mine > r.updatedAt
      const merged = localNewer ? mergeProfiles(remote, local) : mergeProfiles(local, remote)
      if (same(merged, remote)) {
        changed ||= !same(local, remote)
        await Promise.all([putRecord(tx, 'profile', 'me', remote), stamps.put(r.updatedAt, key), outbox.delete(key)])
      } else if (!(localNewer && same(merged, local))) {
        changed ||= !same(merged, local)
        await Promise.all([putRecord(tx, 'profile', 'me', merged), track(tx, 'profile', 'me', merged, Math.max(Date.now(), r.updatedAt + 1, mine + 1))])
      }
      continue
    }
    if (r.updatedAt <= mine) continue
    changed = true
    await Promise.all([putRecord(tx, r.kind, r.id, r.deleted ? null : r.data), stamps.put(r.updatedAt, key), outbox.delete(key)])
  }
  await tx.done
  return { changed }
}

/** First sign-in on this phone: queue every record. A built-in nobody changed keeps the oldest stamp. */
export async function queueEverything() {
  const d = await db()
  await seedIfEmpty(d)
  const tx = d.transaction(SYNCED, 'readwrite')
  const stamps = os(tx, 'stamps'), now = Date.now()
  const items: [Synced, string, unknown][] = [
    ...(await os(tx, 'exercises').getAll() as Exercise[]).map((e): [Synced, string, unknown] => ['exercise', e.id, e]),
    ...(await os(tx, 'workouts').getAll() as Workout[]).map((w): [Synced, string, unknown] => ['workout', w.id, w]),
    ...(await os(tx, 'routines').getAll() as Routine[]).map((r): [Synced, string, unknown] => ['routine', r.id, r]),
    ...(await os(tx, 'plans').getAll() as Plan[]).map((p): [Synced, string, unknown] => ['plan', p.date, p]),
  ]
  const profile = await os(tx, 'profile').get('me')
  if (profile) items.push(['profile', 'me', profile])
  for (const [kind, id, data] of items) {
    const seed = kind === 'exercise' ? SEED_EXERCISES.find((e) => e.id === id) : undefined
    const at = ((await stamps.get(keyOf(kind, id))) as number | undefined) ?? (seed && same(seed, data) ? 1 : now)
    await track(tx, kind, id, data, at)
  }
  await tx.done
}

export const getSyncMeta = async (k: 'owner' | 'cursor'): Promise<string | null> => (await (await db()).get('sync', k)) ?? null
export const setSyncMeta = async (k: 'owner' | 'cursor', v: string) => { await (await db()).put('sync', v, k) }

/** Signing in as someone else: nothing of the last account stays on the phone. */
export async function clearAllLocal() {
  const tx = (await db()).transaction(ALL, 'readwrite')
  await Promise.all([...ALL.map((n) => os(tx, n).clear()), tx.done])
}

/** Restore a backup by adding and updating, never deleting; everything restored is queued. */
export async function mergeBackup(data: AppData) {
  const tx = (await db()).transaction(SYNCED, 'readwrite')
  const local = (await os(tx, 'profile').get('me')) as Profile | undefined
  const items: [Synced, string, unknown][] = [
    ...data.exercises.map((e): [Synced, string, unknown] => ['exercise', e.id, e]),
    ...data.workouts.map((w): [Synced, string, unknown] => ['workout', w.id, w]),
    ...(data.routines ?? []).map((r): [Synced, string, unknown] => ['routine', r.id, r]),
    ...(data.plans ?? []).map((p): [Synced, string, unknown] => ['plan', p.date, p]),
  ]
  if (data.profile) items.push(['profile', 'me', local ? mergeProfiles(local, data.profile) : data.profile])
  for (const [kind, id, v] of items) await Promise.all([putRecord(tx, kind, id, v), track(tx, kind, id, v)])
  await tx.done
}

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
