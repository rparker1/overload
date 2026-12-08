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
