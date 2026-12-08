import { expect, test, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Change } from '../domain/types'

vi.unmock('./cloud')
const { createCloud, fromRow, toRow } = await import('./cloud')

test('toRow/fromRow round-trip a change, including tombstones and the timestamp', () => {
  const live: Change = { kind: 'workout', id: 'a', updatedAt: 1765188000123, deleted: false, data: { id: 'a', sets: [] } }
  const row = toRow(live, 'u1')
  expect(row).toEqual({ user_id: 'u1', kind: 'workout', id: 'a', data: { id: 'a', sets: [] }, updated_at: '2025-12-08T10:00:00.123Z', deleted: false })
  const back = fromRow({ ...row, synced_at: '2026-12-08T10:00:00.123456+00:00' })
  expect(back).toEqual({ ...live, syncedAt: '2026-12-08T10:00:00.123Z' })
  const tomb = fromRow({ ...toRow({ ...live, deleted: true, data: null }, 'u1'), synced_at: '2026-12-08T10:00:01+00:00' })
  expect(tomb).toMatchObject({ deleted: true, data: null, updatedAt: live.updatedAt })
})

test('signUp error text for a taken username reads "That username is taken"', async () => {
  const signUp = vi.fn()
  const stub = (available: boolean, error?: string) => ({
    rpc: vi.fn(async () => ({ data: available, error: null })),
    auth: { signUp: signUp.mockResolvedValue({ data: { session: null }, error: error ? { message: error } : null }) },
  }) as unknown as SupabaseClient
  await expect(createCloud(stub(false)).auth.signUp('a@b.co', 'longpassword', 'ross')).rejects.toThrow('That username is taken')
  expect(signUp).not.toHaveBeenCalled()
  // two people racing for the same name: the database refuses the second
  await expect(createCloud(stub(true, 'Database error saving new user')).auth.signUp('a@b.co', 'longpassword', 'ross')).rejects.toThrow('That username is taken')
  expect(await createCloud(stub(true)).auth.signUp('a@b.co', 'longpassword', 'ross')).toBe('confirm')
})

/** Just enough of the Supabase query builder to page through `records` the way the server does (1000 rows a request). */
function pagedStub(all: Record<string, unknown>[]) {
  const upserts: number[] = []
  const from = () => {
    let since = '', limit = 1000
    const q = {
      select: () => q, eq: () => q, order: () => q,
      gt: (_c: string, v: string) => { since = v; return q },
      limit: (n: number) => { limit = Math.min(n, 1000); return q },
      upsert: async (rows: unknown[]) => { upserts.push(rows.length); return { error: null } },
      then: (ok: (r: unknown) => void) => ok({ data: all.filter((r) => (r.synced_at as string) > since).slice(0, limit), error: null }),
    }
    return q
  }
  return { client: { from } as unknown as SupabaseClient, upserts }
}

test('pull pages through more than 1000 changed records, and push sends big uploads in batches', async () => {
  const all = Array.from({ length: 2500 }, (_, i) => ({
    kind: 'workout', id: `w${i}`, data: {}, deleted: false, updated_at: '2026-12-08T10:00:00Z',
    synced_at: `2026-12-08T10:00:00.${String(i).padStart(6, '0')}+00:00`,
  }))
  const { client, upserts } = pagedStub(all)
  const { remote } = createCloud(client)
  expect(await remote.pull('u1', null)).toHaveLength(2500)
  await remote.push('u1', all.map((r) => ({ kind: 'workout', id: r.id, updatedAt: 1, deleted: false, data: {} })))
  expect(upserts.every((n) => n <= 500)).toBe(true)
  expect(upserts.reduce((a, b) => a + b, 0)).toBe(2500)
})

test('a username search matches _ literally and ignores case and spaces', async () => {
  const { prefixPattern } = await import('./cloud')
  expect(prefixPattern(' Ross_P ')).toBe('ross\\_p%')
  expect(prefixPattern('50%')).toBe('50\\%%')
})

test('photos go to {user}/{photo}.jpg as JPEGs, replacing any earlier upload', async () => {
  const upload = vi.fn(async () => ({ data: {}, error: null }))
  const from = vi.fn(() => ({ upload }))
  await createCloud({ storage: { from } } as unknown as SupabaseClient).photos.upload('u1', 'p', new ArrayBuffer(3))
  expect(from).toHaveBeenCalledWith('progress-photos')
  expect(upload).toHaveBeenCalledWith('u1/p.jpg', expect.any(ArrayBuffer), { contentType: 'image/jpeg', upsert: true })
})

test('deleting the account removes every photo file first, a page at a time, and stops if that fails', async () => {
  const calls: string[] = []
  let left = Array.from({ length: 150 }, (_, i) => ({ name: `p${i}.jpg` }))
  let failRemove = false
  const bucket = {
    list: vi.fn(async (dir: string, o: { limit: number }) => { calls.push(`list ${dir}`); return { data: left.slice(0, o.limit), error: null } }),
    remove: vi.fn(async (paths: string[]) => {
      if (failRemove) return { data: null, error: { message: 'Failed to fetch' } }
      calls.push(`remove ${paths.length}`)
      left = left.filter((f) => !paths.includes(`u1/${f.name}`))
      return { data: paths.map((name) => ({ name })), error: null }
    }),
  }
  const sb = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    storage: { from: () => bucket },
    rpc: vi.fn(async () => { calls.push('rpc'); return { error: null } }),
  } as unknown as SupabaseClient
  await createCloud(sb).auth.deleteAccount()
  expect(calls).toEqual(['list u1', 'remove 100', 'list u1', 'remove 50', 'list u1', 'rpc'])
  left = [{ name: 'x.jpg' }]; failRemove = true; calls.length = 0
  await expect(createCloud(sb).auth.deleteAccount()).rejects.toThrow('Failed to fetch')
  expect(calls).not.toContain('rpc')
})

test('deleting the account stops, without deleting the account, when photo files will not go', async () => {
  const rpc = vi.fn(async () => ({ error: null }))
  const bucket = {
    list: vi.fn(async () => ({ data: [{ name: 'p.jpg' }], error: null })),
    remove: vi.fn(async () => ({ data: [], error: null })), // refused quietly: nothing removed, no error
  }
  const sb = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) }, storage: { from: () => bucket }, rpc } as unknown as SupabaseClient
  await expect(createCloud(sb).auth.deleteAccount()).rejects.toThrow("Couldn't remove your photos")
  expect(rpc).not.toHaveBeenCalled()
  expect(bucket.list).toHaveBeenCalledTimes(1)
})
