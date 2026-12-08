import type { Change, RemoteRow } from '../domain/types'
import type { Remote } from '../sync/engine'
import type { AuthApi, AuthUser } from '../data/cloud'

/** An in-memory account server with the same rules as the real one: an older edit never overwrites a newer one. */
export function fakeCloud({ user = null as AuthUser | null } = {}) {
  const rows = new Map<string, RemoteRow & { userId: string }>()
  const subs = new Set<{ userId: string; cb: (rows: RemoteRow[]) => void }>()
  let tick = 0, writes = 0
  let gate: Promise<void> | null = null
  const server = {
    offline: false,
    reset() { rows.clear(); subs.clear(); server.offline = false; gate = null },
    /** Hold every pull until the returned function is called. */
    hold() { let open = () => {}; gate = new Promise<void>((r) => { open = r }); return () => { gate = null; open() } },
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
    // like the access rules: without a session as that user, writes are refused and reads come back empty
    async push(userId, changes) { down(); if (user?.id !== userId) throw new Error('new row violates row-level security policy'); server.write(userId, changes) },
    async pull(userId, since) { down(); if (gate) await gate; if (user?.id !== userId) return []; return server.rows(userId).filter((r) => !since || r.syncedAt > since) },
    subscribe(userId, cb) { const s = { userId, cb }; subs.add(s); return () => { subs.delete(s) } },
  }
  const authSubs = new Set<(u: AuthUser | null) => void>()
  const taken = new Set(['taken'])
  const setUser = (u: AuthUser | null) => { user = u; authSubs.forEach((cb) => cb(u)) }
  const auth: AuthApi = {
    async current() { return user },
    onChange(cb) { authSubs.add(cb); return () => { authSubs.delete(cb) } },
    async signIn(email, password) {
      down()
      if (password === 'wrong-password') throw new Error('Wrong email or password')
      setUser({ id: `id-${email}`, email, username: email.split('@')[0] })
    },
    async signUp(_email, _password, username) { down(); if (taken.has(username)) throw new Error('That username is taken'); taken.add(username); return 'confirm' },
    async resetPassword() { down() },
    async signOut() { down(); setUser(null) },
    async deleteAccount() { down(); for (const [k, r] of rows) if (r.userId === user?.id) rows.delete(k) },
    async updatePassword() { down() },
    async usernameAvailable(name) { return !taken.has(name) },
  }
  return { auth, remote, server: Object.assign(server, { setUser }) }
}
