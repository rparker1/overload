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
