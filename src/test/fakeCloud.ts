import type { Change, Exercise, RemoteRow, Workout } from '../domain/types'
import type { Remote } from '../sync/engine'
import type { AuthApi, AuthUser, Person, PhotoFiles, SocialApi } from '../data/cloud'
import type { PublicStats } from '../domain/public'

/** An in-memory account server with the same rules as the real one: an older edit never overwrites a newer one. */
export function fakeCloud({ user = null as AuthUser | null } = {}) {
  const rows = new Map<string, RemoteRow & { userId: string }>()
  const subs = new Set<{ userId: string; cb: (rows: RemoteRow[]) => void }>()
  let tick = 0, writes = 0
  let gate: Promise<void> | null = null
  const people = new Map<string, Person>()
  let friendships: { requester: string; addressee: string; status: 'pending' | 'accepted' }[] = []
  const published = new Map<string, PublicStats>()
  const files = new Map<string, ArrayBuffer>()
  const path = (userId: string, id: string) => `${userId}/${id}.jpg`
  const server = {
    offline: false,
    reset() { rows.clear(); subs.clear(); server.offline = false; gate = null; people.clear(); friendships = []; published.clear(); files.clear() },
    addPerson(p: Person) { people.set(p.id, p) },
    befriend(requester: string, addressee: string, status: 'pending' | 'accepted' = 'accepted') { friendships.push({ requester, addressee, status }) },
    publish(id: string, st: PublicStats) { published.set(id, st) },
    stats: (id: string) => published.get(id),
    file: (userId: string, id: string) => files.get(path(userId, id)),
    friendships: () => friendships,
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
    async deleteAccount() {
      down()
      for (const [k, r] of rows) if (r.userId === user?.id) rows.delete(k)
      for (const k of files.keys()) if (k.startsWith(`${user?.id}/`)) files.delete(k)
    },
    async updatePassword() { down() },
    async usernameAvailable(name) { return !taken.has(name) },
  }
  // the same reach as the access rules: yourself, and accepted friends for workouts, exercises and stats
  const me = () => { down(); if (!user) throw new Error('JWT expired'); return user.id }
  const pairOf = (a: string, b: string) => friendships.find((f) => (f.requester === a && f.addressee === b) || (f.requester === b && f.addressee === a))
  const visible = (id: string) => id === me() || pairOf(me(), id)?.status === 'accepted'
  const social: SocialApi = {
    async publishStats(userId, st) { if (me() !== userId) throw new Error('row-level security'); published.set(userId, structuredClone(st)) },
    async lists(userId) {
      me()
      const mine = friendships.filter((f) => f.requester === userId || f.addressee === userId)
      const other = (f: (typeof mine)[number]) => people.get(f.requester === userId ? f.addressee : f.requester)!
      return {
        me: people.get(userId) ?? null,
        friends: mine.filter((f) => f.status === 'accepted').map(other),
        incoming: mine.filter((f) => f.status === 'pending' && f.addressee === userId).map(other),
        outgoing: mine.filter((f) => f.status === 'pending' && f.requester === userId).map(other),
      }
    },
    async search(text, userId) {
      me()
      const q = text.trim().toLowerCase()
      return q ? [...people.values()].filter((p) => p.id !== userId && p.username.startsWith(q)).sort((a, b) => a.username.localeCompare(b.username)).slice(0, 10) : []
    },
    async request(username) {
      const mine = me(), them = [...people.values()].find((p) => p.username === username.toLowerCase())
      if (!them || them.id === mine) return 'not_found'
      const f = pairOf(mine, them.id)
      if (f?.status === 'accepted') return 'accepted'
      if (f && f.requester === them.id) { f.status = 'accepted'; return 'accepted' }
      if (!f) friendships.push({ requester: mine, addressee: them.id, status: 'pending' })
      return 'requested'
    },
    async accept(userId, from) { me(); const f = friendships.find((x) => x.requester === from && x.addressee === userId); if (f) f.status = 'accepted' },
    async remove(userId, other) { me(); friendships = friendships.filter((f) => f !== pairOf(userId, other)) },
    async stats(ids) { return Object.fromEntries(ids.filter(visible).flatMap((id) => (published.has(id) ? [[id, published.get(id)!]] : []))) },
    async workouts(ids, limit) {
      const ok = ids.filter(visible)
      return [...rows.values()].filter((r) => ok.includes(r.userId) && r.kind === 'workout' && !r.deleted)
        .map((r) => ({ userId: r.userId, workout: r.data as Workout })).sort((a, b) => b.workout.date.localeCompare(a.workout.date)).slice(0, limit)
    },
    async exercises(id) { return visible(id) ? [...rows.values()].filter((r) => r.userId === id && r.kind === 'exercise' && !r.deleted).map((r) => r.data as Exercise) : [] },
    async setDisplayName(userId, name) { if (me() !== userId) throw new Error('row-level security'); const p = people.get(userId); if (p) p.displayName = name.trim() },
  }
  // like the bucket rules: only the owner, signed in, reaches {userId}/...
  const owner = (userId: string) => { down(); if (user?.id !== userId) throw new Error('new row violates row-level security policy') }
  const photos: PhotoFiles = {
    async upload(userId, id, bytes) { owner(userId); files.set(path(userId, id), bytes.slice(0)) },
    async download(userId, id) { owner(userId); const f = files.get(path(userId, id)); if (!f) throw new Error('Object not found'); return f.slice(0) },
    async remove(userId, id) { owner(userId); files.delete(path(userId, id)) },
  }
  return { auth, remote, social, photos, server: Object.assign(server, { setUser }) }
}
