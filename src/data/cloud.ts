import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { Change, Exercise, Kind, RemoteRow, Workout } from '../domain/types'
import type { PublicStats } from '../domain/public'
import type { Remote } from '../sync/engine'

// the publishable key is meant to ship in the app; access rules in the database do the protecting
const URL = 'https://rnpddlsqaogwtjinmole.supabase.co'
const KEY = 'sb_publishable_1C9cv_meho9CFWVkhAc08g_A92BQ_ux'

export interface AuthUser { id: string; email: string; username: string }
export interface AuthApi {
  current(): Promise<AuthUser | null>
  onChange(cb: (u: AuthUser | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string, username: string): Promise<'confirm' | 'signed-in'>
  resetPassword(email: string): Promise<void>
  signOut(): Promise<void>
  /** Deletes the account and everything in it; the caller then signs out. */
  deleteAccount(): Promise<void>
  updatePassword(password: string): Promise<void>
  usernameAvailable(name: string): Promise<boolean>
}

export interface Person { id: string; username: string; displayName: string }
export interface FriendLists { me: Person | null; friends: Person[]; incoming: Person[]; outgoing: Person[] }
export interface FriendWorkout { userId: string; workout: Workout }
export interface SocialApi {
  publishStats(userId: string, s: PublicStats): Promise<void>
  lists(userId: string): Promise<FriendLists>
  /** Usernames starting with `text`, at most 10, never yourself. */
  search(text: string, userId: string): Promise<Person[]>
  request(username: string): Promise<'requested' | 'accepted' | 'not_found'>
  accept(userId: string, from: string): Promise<void>
  /** Decline, cancel or unfriend: the friendship goes whichever way round it was made. */
  remove(userId: string, other: string): Promise<void>
  stats(ids: string[]): Promise<Record<string, PublicStats>>
  /** Newest first by workout date. */
  workouts(ids: string[], limit: number): Promise<FriendWorkout[]>
  exercises(id: string): Promise<Exercise[]>
  setDisplayName(userId: string, name: string): Promise<void>
}

/** Progress-photo images in the private bucket, at {userId}/{photoId}.jpg; only the owner can reach them. */
export interface PhotoFiles {
  upload(userId: string, id: string, bytes: ArrayBuffer): Promise<void>
  download(userId: string, id: string): Promise<ArrayBuffer>
  remove(userId: string, id: string): Promise<void>
}
const BUCKET = 'progress-photos'
const photoPath = (userId: string, id: string) => `${userId}/${id}.jpg`

/** Usernames are a–z 0–9 _, and _ is a wildcard in a LIKE pattern, so it must be escaped. */
export const prefixPattern = (text: string) => `${text.trim().toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`

export const toRow = (c: Change, userId: string) =>
  ({ user_id: userId, kind: c.kind, id: c.id, data: c.data, updated_at: new Date(c.updatedAt).toISOString(), deleted: c.deleted })

export const fromRow = (r: Record<string, unknown>): RemoteRow => ({
  kind: r.kind as Kind, id: r.id as string, data: (r.data ?? null) as unknown, deleted: !!r.deleted,
  updatedAt: Date.parse(r.updated_at as string),
  // one format for every cursor comparison; dropping microseconds only re-reads a row, which is harmless
  syncedAt: new Date(r.synced_at as string).toISOString(),
})

const toUser = (u: User | null | undefined): AuthUser | null =>
  u ? { id: u.id, email: u.email ?? '', username: (u.user_metadata?.username as string) ?? '' } : null

const TAKEN = 'That username is taken'
const PAGE = 1000, PUSH_BATCH = 500
function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password'
  if (/email not confirmed/i.test(message)) return 'Confirm your email first. The link is in your inbox'
  if (/database error saving new user/i.test(message)) return TAKEN // the username was claimed a moment earlier
  if (/rate limit/i.test(message)) return 'Too many emails sent. Try again in an hour'
  return message
}
const check = ({ error }: { error: { message: string } | null }) => { if (error) throw new Error(friendly(error.message)) }

const toPerson = (r: { id: string; username: string; display_name: string }): Person => ({ id: r.id, username: r.username, displayName: r.display_name })
const STATS = 'user_id, level, xp, ranks, prs'

export function createCloud(sb: SupabaseClient): { auth: AuthApi; remote: Remote; social: SocialApi; photos: PhotoFiles } {
  const bucket = () => sb.storage.from(BUCKET)
  /** The database can't remove storage files itself, so they go first; if that fails the account stays whole. */
  async function removeAllPhotos(userId: string) {
    for (let pass = 0; pass < 100; pass++) {
      const { data, error } = await bucket().list(userId, { limit: 100 })
      check({ error })
      if (!data?.length) return
      const removed = await bucket().remove(data.map((f) => `${userId}/${f.name}`))
      check(removed)
      if (!removed.data?.length) break // refused without an error: stop rather than loop
    }
    throw new Error("Couldn't remove your photos, so the account was kept. Try again.")
  }
  const home = () => location.origin + import.meta.env.BASE_URL
  const auth: AuthApi = {
    async current() { return toUser((await sb.auth.getSession()).data.session?.user) },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(toUser(s?.user)))
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) { check(await sb.auth.signInWithPassword({ email, password })) },
    async signUp(email, password, username) {
      if (!(await auth.usernameAvailable(username))) throw new Error(TAKEN)
      const res = await sb.auth.signUp({ email, password, options: { data: { username, display_name: username }, emailRedirectTo: home() } })
      check(res)
      return res.data.session ? 'signed-in' : 'confirm'
    },
    async resetPassword(email) { check(await sb.auth.resetPasswordForEmail(email, { redirectTo: home() })) },
    // this phone only, and the session is removed before any request, so it works offline; other devices stay signed in
    async signOut() { await sb.auth.signOut({ scope: 'local' }) },
    async deleteAccount() {
      const id = (await sb.auth.getSession()).data.session?.user.id
      if (id) await removeAllPhotos(id)
      check(await sb.rpc('delete_my_account'))
    },
    async updatePassword(password) { check(await sb.auth.updateUser({ password })) },
    async usernameAvailable(name) {
      const { data, error } = await sb.rpc('username_available', { name })
      check({ error })
      return !!data
    },
  }
  const remote: Remote = {
    async push(userId, changes) {
      for (let i = 0; i < changes.length; i += PUSH_BATCH)
        check(await sb.from('records').upsert(changes.slice(i, i + PUSH_BATCH).map((c) => toRow(c, userId)), { onConflict: 'user_id,kind,id' }))
    },
    async pull(userId, since) {
      // the server returns at most 1000 rows a request, so page on the exact synced_at of the last row seen
      const out: RemoteRow[] = []
      for (let after = since; ;) {
        let q = sb.from('records').select('*').eq('user_id', userId).order('synced_at')
        if (after) q = q.gt('synced_at', after)
        const { data, error } = await q.limit(PAGE)
        check({ error })
        const rows = (data ?? []) as Record<string, unknown>[]
        out.push(...rows.map(fromRow))
        if (rows.length < PAGE) return out
        after = rows[rows.length - 1].synced_at as string
      }
    },
    subscribe(userId, onRows) {
      // the live message only says which record changed; read it back so every field arrives in the usual format
      // a fresh topic each time: reusing one that is still closing makes .on() throw
      const ch = sb.channel(`records:${userId}:${crypto.randomUUID()}`).on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `user_id=eq.${userId}` },
        async (p) => {
          if (closed) return
          const k = p.new as { kind?: string; id?: string }
          if (!k?.kind || !k.id) return
          const { data } = await sb.from('records').select('*').eq('user_id', userId).eq('kind', k.kind).eq('id', k.id)
          if (data?.length && !closed) onRows(data.map(fromRow))
        }).subscribe()
      let closed = false
      return () => { closed = true; void sb.removeChannel(ch) }
    },
  }
  const people = async (ids: string[]) => {
    if (!ids.length) return new Map<string, Person>()
    const { data, error } = await sb.from('profiles').select('id, username, display_name').in('id', ids)
    check({ error })
    return new Map((data ?? []).map((r) => [r.id as string, toPerson(r)]))
  }
  const social: SocialApi = {
    async publishStats(userId, st) {
      check(await sb.from('public_stats').upsert({ user_id: userId, ...st, updated_at: new Date().toISOString() }))
    },
    async lists(userId) {
      const { data, error } = await sb.from('friendships').select('requester, addressee, status')
      check({ error })
      const rows = (data ?? []) as { requester: string; addressee: string; status: string }[]
      const other = (r: (typeof rows)[number]) => (r.requester === userId ? r.addressee : r.requester)
      const who = await people([userId, ...rows.map(other)])
      const pick = (keep: (r: (typeof rows)[number]) => boolean) => rows.filter(keep).flatMap((r) => who.get(other(r)) ?? [])
      return {
        me: who.get(userId) ?? null,
        friends: pick((r) => r.status === 'accepted'),
        incoming: pick((r) => r.status === 'pending' && r.addressee === userId),
        outgoing: pick((r) => r.status === 'pending' && r.requester === userId),
      }
    },
    async search(text, userId) {
      if (!text.trim()) return []
      const { data, error } = await sb.from('profiles').select('id, username, display_name')
        .ilike('username', prefixPattern(text)).neq('id', userId).order('username').limit(10)
      check({ error })
      return (data ?? []).map(toPerson)
    },
    async request(username) {
      const { data, error } = await sb.rpc('request_friend', { username })
      check({ error })
      return data as 'requested' | 'accepted' | 'not_found'
    },
    async accept(userId, from) {
      check(await sb.from('friendships').update({ status: 'accepted' }).eq('requester', from).eq('addressee', userId))
    },
    async remove(userId, other) {
      check(await sb.from('friendships').delete()
        .or(`and(requester.eq.${userId},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${userId})`))
    },
    async stats(ids) {
      if (!ids.length) return {}
      const { data, error } = await sb.from('public_stats').select(STATS).in('user_id', ids)
      check({ error })
      return Object.fromEntries((data ?? []).map(({ user_id, ...st }) => [user_id as string, st as PublicStats]))
    },
    async workouts(ids, limit) {
      if (!ids.length) return []
      const { data, error } = await sb.from('records').select('user_id, data').eq('kind', 'workout').eq('deleted', false)
        .in('user_id', ids).order('data->>date', { ascending: false }).limit(limit)
      check({ error })
      return (data ?? []).map((r) => ({ userId: r.user_id as string, workout: r.data as Workout }))
    },
    async exercises(id) {
      const { data, error } = await sb.from('records').select('data').eq('kind', 'exercise').eq('deleted', false).eq('user_id', id)
      check({ error })
      return (data ?? []).map((r) => r.data as Exercise)
    },
    async setDisplayName(userId, name) {
      check(await sb.from('profiles').update({ display_name: name.trim() }).eq('id', userId))
    },
  }
  const photos: PhotoFiles = {
    async upload(userId, id, bytes) { check(await bucket().upload(photoPath(userId, id), bytes, { contentType: 'image/jpeg', upsert: true })) },
    async download(userId, id) {
      const { data, error } = await bucket().download(photoPath(userId, id))
      check({ error })
      return data!.arrayBuffer()
    },
    async remove(userId, id) { check(await bucket().remove([photoPath(userId, id)])) },
  }
  return { auth, remote, social, photos }
}

export const cloud = createCloud(createClient(URL, KEY))
