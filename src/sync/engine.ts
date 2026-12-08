import * as db from '../data/db'
import type { Change, RemoteRow } from '../domain/types'

export interface Remote {
  push(userId: string, changes: Change[]): Promise<void>
  pull(userId: string, since: string | null): Promise<RemoteRow[]>
  subscribe(userId: string, onRows: (rows: RemoteRow[]) => void): () => void
}
export type SyncStatus = { state: 'synced' | 'syncing' | 'offline' | 'error'; waiting: number }

/** Thrown by start() when this phone holds another account's unsynced changes. */
export class OwnerConflict extends Error {
  constructor(public waiting: number) {
    super(`This phone has ${waiting} ${waiting === 1 ? 'change' : 'changes'} from another account that ${waiting === 1 ? "hasn't" : "haven't"} synced yet. Sign in to that account first so nothing is lost.`)
  }
}

const DEBOUNCE_MS = 300, MAX_BACKOFF_MS = 30_000, OVERLAP_MS = 10_000

/** Keeps the phone and the account in step: the phone is always written first, the account follows as soon as it can. */
export function createSync({ remote, userId, onApplied }: { remote: Remote; userId: string; onApplied: () => void; now?: () => number }) {
  let status: SyncStatus = { state: 'synced', waiting: 0 }
  let debounce: ReturnType<typeof setTimeout> | undefined, retry: ReturnType<typeof setTimeout> | undefined
  let attempt = 0, stopped = false, unsubscribe = () => {}
  let chain: Promise<unknown> = Promise.resolve()
  const listeners = new Set<(s: SyncStatus) => void>()

  const set = (state: SyncStatus['state'], waiting: number) => {
    status = { state, waiting }
    listeners.forEach((cb) => cb(status))
  }
  const failed = async () => {
    set(navigator.onLine === false ? 'offline' : 'error', (await db.pendingChanges()).length)
    clearTimeout(retry)
    if (!stopped) retry = setTimeout(() => void cycle(), Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt++))
  }
  // one network job at a time, so a push never races a pull over the same queue
  const serial = <T>(job: () => Promise<T>): Promise<T> => { const p = chain.then(job, job); chain = p.catch(() => {}); return p }

  async function apply(rows: RemoteRow[]) {
    // after stop the phone may already be cleared for someone else; late arrivals must not land there
    if (!rows.length || stopped) return
    const { changed } = await db.applyRemote(rows)
    const cursor = await db.getSyncMeta('cursor'), latest = rows.reduce((m, r) => (r.syncedAt > m ? r.syncedAt : m), cursor ?? '')
    if (latest !== cursor) await db.setSyncMeta('cursor', latest)
    if (changed) onApplied()
  }

  const pull = () => serial(async () => {
    const cursor = await db.getSyncMeta('cursor')
    // re-read a few seconds back: a write committed late can carry an earlier time than one already seen
    await apply(await remote.pull(userId, cursor && new Date(Date.parse(cursor) - OVERLAP_MS).toISOString()))
  })

  const push = () => serial(async () => {
    const changes = await db.pendingChanges()
    if (changes.length) {
      set('syncing', changes.length)
      await remote.push(userId, changes)
      await db.clearPending(changes)
    }
    const left = (await db.pendingChanges()).length
    attempt = 0
    clearTimeout(retry)
    set(left ? 'syncing' : 'synced', left)
    if (left) nudge()
    return left === 0
  })

  async function flush(): Promise<boolean> {
    try { return await push() } catch { await failed(); return false }
  }
  async function cycle() {
    try { await pull() } catch { await failed(); return false }
    return flush()
  }
  function nudge() {
    clearTimeout(debounce)
    if (!stopped) debounce = setTimeout(() => void flush(), DEBOUNCE_MS)
  }

  const onOnline = () => void cycle()
  const onVisible = () => { if (document.visibilityState !== 'hidden') void cycle() }

  return {
    async start() {
      const owner = await db.getSyncMeta('owner')
      if (owner !== null && owner !== userId) {
        const waiting = (await db.pendingChanges()).length
        if (waiting) throw new OwnerConflict(waiting)
      }
      if (stopped) return
      if (owner === null) await db.queueEverything() // first sign-in on this phone: everything already here goes up
      else if (owner !== userId) { await db.clearAllLocal(); onApplied() } // someone else's data never mixes with this account
      if (owner !== userId) await db.setSyncMeta('owner', userId)
      if (stopped) return // React can stop an engine while it is still starting
      window.addEventListener('online', onOnline)
      document.addEventListener('visibilitychange', onVisible)
      unsubscribe = remote.subscribe(userId, (rows) => void serial(() => apply(rows)).then(() => nudge(), failed))
      await cycle()
    },
    /** Stops all syncing; resolves once any request already under way has finished. */
    stop(): Promise<void> {
      stopped = true
      clearTimeout(debounce); clearTimeout(retry)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
      unsubscribe()
      return chain.then(() => {})
    },
    nudge,
    flush,
    status: () => status,
    onStatus(cb: (s: SyncStatus) => void) { listeners.add(cb); return () => { listeners.delete(cb) } },
  }
}
