// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, test } from 'vitest'

const dir = join(__dirname, '..')
const stub = readFileSync(join(__dirname, 'stub.sql'), 'utf8')
const migrations = readdirSync(join(dir, 'migrations')).sort().map((f) => readFileSync(join(dir, 'migrations', f), 'utf8'))

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const C = '00000000-0000-0000-0000-00000000000c'
let db: PGlite

const su = async () => { await db.exec('reset role') }
const as = async (uid: string | null) => {
  await su()
  await db.exec(uid ? `set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false)` : `set role anon; select set_config('request.jwt.claim.sub', '', false)`)
}
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows
const signUp = async (id: string, username: string) => {
  await su()
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${username}@x.test`, { username }])
}
const write = (kind: string, id: string, data: object = {}) =>
  q(`insert into records (user_id, kind, id, data, updated_at) values (auth.uid(), $1, $2, $3, now())`, [kind, id, data])
const kinds = ['exercise', 'workout', 'routine', 'plan', 'profile', 'photo']
const seedAll = async (uid: string) => {
  await as(uid)
  for (const k of kinds) await write(k, `${k}-1`)
  await q(`insert into public_stats (user_id, level, xp) values (auth.uid(), 3, 300) on conflict (user_id) do update set level = 3`)
  await q(`insert into storage.objects (bucket_id, name, owner) values ('progress-photos', $1, auth.uid())`, [`${uid}/p1.jpg`])
}
const visibleTo = async (viewer: string, owner: string) => {
  await as(viewer)
  return {
    kinds: (await q<{ kind: string }>(`select kind from records where user_id = $1 order by kind`, [owner])).map((r) => r.kind),
    stats: (await q(`select * from public_stats where user_id = $1`, [owner])).length,
    photos: (await q(`select * from storage.objects where name like $1`, [`${owner}/%`])).length,
  }
}
const befriend = async (a: string, b: string, bName: string) => {
  await as(a); await q(`select request_friend($1)`, [bName])
  await as(b); await q(`update friendships set status = 'accepted' where requester = $1 and addressee = $2`, [a, b])
}

beforeEach(async () => {
  db = new PGlite()
  await db.exec(stub)
  for (const m of migrations) await db.exec(m)
  await signUp(A, 'alice'); await signUp(B, 'bob'); await signUp(C, 'carol')
})

describe('accounts', () => {
  test('signing up creates a profile with the chosen username', async () => {
    await as(A)
    expect(await q(`select username, display_name from profiles where id = $1`, [A])).toEqual([{ username: 'alice', display_name: 'alice' }])
  })
  test('a taken username (any case) is not available, and a second sign-up with it fails', async () => {
    await as(null)
    expect((await q<{ ok: boolean }>(`select username_available('ALICE') as ok`))[0].ok).toBe(false)
    expect((await q<{ ok: boolean }>(`select username_available('dave') as ok`))[0].ok).toBe(true)
    await expect(signUp('00000000-0000-0000-0000-0000000000dd', 'Alice')).rejects.toThrow()
  })
  test('a username outside 3–20 a–z0–9_ is rejected', async () => {
    await as(null)
    for (const bad of ['ab', 'a'.repeat(21), 'has space', 'émile']) expect((await q<{ ok: boolean }>(`select username_available($1) as ok`, [bad]))[0].ok).toBe(false)
    await expect(signUp('00000000-0000-0000-0000-0000000000dd', 'no way')).rejects.toThrow()
  })
  test('any signed-in user can search profiles by username; anon cannot', async () => {
    await as(B)
    expect(await q(`select username from profiles where username like 'ali%'`)).toEqual([{ username: 'alice' }])
    await as(null)
    expect(await q(`select username from profiles`)).toEqual([])
  })
  test('delete_my_account removes the user, profile, records, stats and friendships', async () => {
    await seedAll(A); await befriend(A, B, 'bob')
    await as(A); await q(`select delete_my_account()`)
    await su()
    for (const [t, col] of [['auth.users', 'id'], ['profiles', 'id'], ['records', 'user_id'], ['public_stats', 'user_id']])
      expect(await q(`select 1 from ${t} where ${col} = $1`, [A])).toEqual([])
    expect(await q(`select 1 from friendships where $1 in (requester, addressee)`, [A])).toEqual([])
  })
})

describe('photos', () => {
  test('the photo bucket takes only JPEGs up to 2 MB', async () => {
    await su()
    expect(await q(`select file_size_limit, allowed_mime_types from storage.buckets where id = 'progress-photos'`))
      .toEqual([{ file_size_limit: 2097152, allowed_mime_types: ['image/jpeg'] }])
  })
})

describe('records', () => {
  test('records are on the live-update channel', async () => {
    const r = await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'records'`)
    expect(r.rows).toHaveLength(1)
  })
  test('owners can write and read their own records of every kind', async () => {
    await seedAll(A)
    expect(await visibleTo(A, A)).toEqual({ kinds: [...kinds].sort(), stats: 1, photos: 1 })
  })
  test('a stranger reads none of another user\'s records, stats or photos', async () => {
    await seedAll(A)
    expect(await visibleTo(B, A)).toEqual({ kinds: [], stats: 0, photos: 0 })
    await as(null)
    expect(await q(`select * from records`)).toEqual([])
  })
  test('no one can write another user\'s records or stats', async () => {
    await seedAll(A)
    await as(B)
    await expect(q(`insert into records (user_id, kind, id, data, updated_at) values ($1, 'workout', 'x', '{}', now())`, [A])).rejects.toThrow()
    await expect(q(`insert into public_stats (user_id, level) values ($1, 99)`, [A])).rejects.toThrow()
    await q(`update records set data = '{"hacked":true}' where user_id = $1`, [A])
    await q(`delete from records where user_id = $1`, [A])
    await as(A)
    expect((await q(`select * from records where data ? 'hacked'`)).length).toBe(0)
    expect((await q(`select * from records`)).length).toBe(kinds.length)
  })
  test('an older edit never overwrites a newer one on the server', async () => {
    await as(A)
    const up = (data: object, at: string) => q(`insert into records (user_id, kind, id, data, updated_at) values (auth.uid(), 'exercise', 'squat', $1, $2)
      on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted`, [data, at])
    await up({ rest: 240 }, '2026-12-08T10:00:00Z')
    await up({ rest: 180 }, '2026-12-01T10:00:00Z')
    expect((await q<{ data: { rest: number } }>(`select data from records where id = 'squat'`))[0].data.rest).toBe(240)
    await up({ rest: 90 }, '2026-12-09T10:00:00Z')
    expect((await q<{ data: { rest: number } }>(`select data from records where id = 'squat'`))[0].data.rest).toBe(90)
  })
  test('synced_at is set by the server on every insert and update', async () => {
    await as(A)
    await q(`insert into records (user_id, kind, id, data, updated_at, synced_at) values (auth.uid(), 'workout', 'w', '{}', now(), '2000-01-01')`)
    const [first] = await q<{ synced_at: Date }>(`select synced_at from records where id = 'w'`)
    expect(first.synced_at.getFullYear()).toBeGreaterThan(2000)
    await q(`update records set data = '{"a":1}', synced_at = '2000-01-01' where id = 'w'`)
    const [second] = await q<{ synced_at: Date }>(`select synced_at from records where id = 'w'`)
    expect(second.synced_at.getTime()).toBeGreaterThanOrEqual(first.synced_at.getTime())
  })
})

describe('friends', () => {
  test('a pending request shares nothing', async () => {
    await seedAll(A)
    await as(A); expect((await q<{ r: string }>(`select request_friend('bob') as r`))[0].r).toBe('requested')
    expect(await visibleTo(B, A)).toEqual({ kinds: [], stats: 0, photos: 0 })
  })
  test('after accepting, a friend reads workout and exercise records and public_stats, but not profile, routine, plan or photo records, nor photo files', async () => {
    await seedAll(A); await befriend(A, B, 'bob')
    expect(await visibleTo(B, A)).toEqual({ kinds: ['exercise', 'workout'], stats: 1, photos: 0 })
    expect(await visibleTo(C, A)).toEqual({ kinds: [], stats: 0, photos: 0 })
  })
  test('only the addressee can accept; the requester cannot accept their own request', async () => {
    await seedAll(A)
    await as(B); await q(`select request_friend('alice')`)
    await q(`update friendships set status = 'accepted' where requester = $1`, [B])
    expect(await visibleTo(B, A)).toEqual({ kinds: [], stats: 0, photos: 0 })
    await expect(q(`update friendships set requester = $1 where requester = $2`, [C, B])).rejects.toThrow()
  })
  test('either side can remove the friendship, and sharing stops', async () => {
    await seedAll(A); await befriend(A, B, 'bob')
    await as(B); await q(`delete from friendships where $1 in (requester, addressee)`, [A])
    expect(await visibleTo(B, A)).toEqual({ kinds: [], stats: 0, photos: 0 })
  })
  test('request_friend to someone who already asked you accepts it', async () => {
    await seedAll(A)
    await as(B); expect((await q<{ r: string }>(`select request_friend('alice') as r`))[0].r).toBe('requested')
    await as(A); expect((await q<{ r: string }>(`select request_friend('BOB') as r`))[0].r).toBe('accepted')
    expect((await visibleTo(B, A)).kinds).toEqual(['exercise', 'workout'])
  })
  test('request_friend returns not_found for an unknown username or yourself', async () => {
    await as(A)
    expect((await q<{ r: string }>(`select request_friend('nobody') as r`))[0].r).toBe('not_found')
    expect((await q<{ r: string }>(`select request_friend('alice') as r`))[0].r).toBe('not_found')
  })
  test('signed-out callers cannot run the account functions', async () => {
    await as(null)
    for (const call of [`select public.are_friends(gen_random_uuid(), gen_random_uuid())`, `select public.request_friend('x')`, `select public.delete_my_account()`])
      await expect(db.query(call)).rejects.toThrow(/permission denied/)
  })
  test('a stranger cannot see who else is friends', async () => {
    await befriend(A, B, 'bob')
    await as(C)
    expect(await q(`select * from friendships`)).toEqual([])
  })
})
