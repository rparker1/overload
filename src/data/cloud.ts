import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { Change, Kind, RemoteRow } from '../domain/types'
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

export function createCloud(sb: SupabaseClient): { auth: AuthApi; remote: Remote } {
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
    async deleteAccount() { check(await sb.rpc('delete_my_account')) },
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
  return { auth, remote }
}

export const cloud = createCloud(createClient(URL, KEY))
