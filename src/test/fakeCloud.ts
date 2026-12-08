import type { Change, RemoteRow } from '../domain/types'
import type { Remote } from '../sync/engine'

/** An in-memory account server with the same rules as the real one: an older edit never overwrites a newer one. */
export function fakeCloud() {
  const rows = new Map<string, RemoteRow & { userId: string }>()
  const subs = new Set<{ userId: string; cb: (rows: RemoteRow[]) => void }>()
  let tick = 0, writes = 0
  const server = {
    offline: false,
    get writes() { return writes },
    rows: (userId: string) => [...rows.values()].filter((r) => r.userId === userId).map(({ userId: _u, ...r }) => r),
    row: (userId: string, kind: string, id: string) => server.rows(userId).find((r) => r.kind === kind && r.id === id),
    /** Another device saving straight to the account. */
    write(userId: string, changes: Change[]) {
      const out: RemoteRow[] = []
      for (const c of changes) {
        const key = `${userId}:${c.kind}:${c.id}`, old = rows.get(key)
        writes++
        if (old && c.updatedAt < old.updatedAt) continue
        const row = { ...c, userId, syncedAt: new Date(Date.UTC(2026, 11, 8) + ++tick).toISOString() }
        rows.set(key, row)
        out.push({ kind: row.kind, id: row.id, data: row.data, updatedAt: row.updatedAt, deleted: row.deleted, syncedAt: row.syncedAt })
      }
      for (const s of subs) if (s.userId === userId && out.length) queueMicrotask(() => s.cb(out))
    },
  }
  const down = () => { if (server.offline) throw new Error('Failed to fetch') }
  const remote: Remote = {
    async push(userId, changes) { down(); server.write(userId, changes) },
    async pull(userId, since) { down(); return server.rows(userId).filter((r) => !since || r.syncedAt > since) },
    subscribe(userId, cb) { const s = { userId, cb }; subs.add(s); return () => { subs.delete(s) } },
  }
  return { remote, server }
}
