# Accounts and Sync (PR 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Users register and sign in, and every change on the phone reaches Supabase as soon as possible while logging stays offline-first. All tables and access rules for the later friends and photos PRs ship here, tested before merge.

**Architecture:**
- **Local queue.** IndexedDB stays the main copy. Every save or delete in `src/data/db.ts` also writes an outbox entry and an edit stamp in the same transaction.
- **Sync engine.** `src/sync/engine.ts` pushes the outbox and pulls and merges remote rows, through a `Remote` interface.
- **One door to Supabase.** `src/data/cloud.ts` is the only file that imports `@supabase/supabase-js`. It exports `cloud = { auth, remote }`; tests replace it with an in-memory fake.
- **Database tests.** The schema and access rules live in `supabase/migrations/` and are tested with PGlite (Postgres in the test runner), with a stub of Supabase's `auth` and `storage` schemas.

**Tech Stack:** React 19, TypeScript, idb, Vitest, `@supabase/supabase-js` (new runtime dependency), `@electric-sql/pglite` (new dev dependency).

**Spec:** `docs/superpowers/specs/2026-12-08-accounts-sync-social-design.md`

## Global Constraints

- Supabase URL `https://rnpddlsqaogwtjinmole.supabase.co`, publishable key `sb_publishable_1C9cv_meho9CFWVkhAc08g_A92BQ_ux`. Never the secret key.
- Logging a set never waits on the network.
- Record kinds: `exercise`, `workout`, `routine`, `plan`, `profile`, `photo`.
  - Friends may read `workout` and `exercise` only.
  - Everything else is owner-only.
- Username: 3–20 characters, `a–z 0–9 _`, unique, case-insensitive.
- **Push triggers:**
  - 300 ms after a save;
  - on `online`;
  - when the app becomes visible;
  - after sign-in;
  - every 30 s while anything is waiting.
- **Pull triggers:** on sign-in, app open and becoming visible, plus a live subscription while open.
- **Merge:** a later `updatedAt` wins per item; a tombstone deletes; pulled changes are not re-queued.
- **Profile merge:** bodyweights and measurements are combined by date; other fields come from the newer copy.
- **Account required:** no local-only mode. The phone's unowned data is uploaded on first sign-in. A different account signing in clears local data first.
- **Restore while signed in:** adds and updates only, never deletes.
- `npm test` and `npm run build` both pass before any push. UK English in all copy.

## Review Focus

1. **Offline workout, then reconnect:** a workout saved with no network is still on the phone and reaches the server after `online` fires. Covered in Task 3.
2. **Two devices edit the same workout:** the later edit wins on both, and neither re-uploads the other's change in a loop. Task 3.
3. **A friend who is not yet accepted** reads `records`, `public_stats` or a photo object: nothing comes back. Task 1.
4. **Sign-out with changes waiting:** the user is warned, and data is not cleared until the push succeeds or they confirm. Task 5.
5. **Existing user (local data, no owner) registers:** all their workouts, routines, plans, exercises and profile are queued and uploaded; nothing is cleared. Task 3.

---

### Task 1: Database schema, access rules and their tests

**Files:**
- Create: `supabase/config.toml` (minimal: `project_id = "overload"`)
- Create: `supabase/migrations/20261208000001_accounts_sync_social.sql`
- Create: `supabase/tests/stub.sql` (test-only stand-ins for Supabase's `auth` and `storage` schemas)
- Create: `supabase/tests/db.test.ts` (`// @vitest-environment node`)
- Modify: `package.json` (dev dependency `@electric-sql/pglite`)

**Interfaces:**
- Produces tables `profiles`, `public_stats`, `records`, `friendships`, exactly as in the spec's table, plus `records.synced_at` set by a trigger to `now()` on insert and update.
- Produces functions:
  - `public.are_friends(a uuid, b uuid) returns boolean`
  - `public.username_available(name text) returns boolean`
  - `public.delete_my_account() returns void`
  - `public.request_friend(username text) returns text` — returns `'requested'`, `'accepted'` (when they had already asked you) or `'not_found'`; used in PR 2.
- Produces a trigger on `auth.users` insert that creates `profiles` from `raw_user_meta_data->>'username'` and `'display_name'`, falling back to the username.
- Produces a private storage bucket `progress-photos`; policies allow the owner only, path `{uid}/…`.
- Produces RLS on every table.

**Stub for tests** (`stub.sql`):
- roles `anon` and `authenticated`;
- `auth.users(id uuid primary key, email text, raw_user_meta_data jsonb)`;
- `auth.uid()` returning `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`;
- `storage.buckets(id text primary key, name text, public boolean)`;
- `storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid)` with RLS enabled;
- `storage.foldername(name text) returns text[]` (split on `/`, without the last part).

**Test helper:** `as(uid)` runs `set role authenticated; select set_config('request.jwt.claim.sub', uid, false)`. Users are created by inserting into `auth.users` as the superuser.

- [ ] **Step 1: Install PGlite and write the failing tests** in `supabase/tests/db.test.ts`. One fresh database per test file: run `stub.sql`, then the migration. Tests:
  - `signing up creates a profile with the chosen username`
  - `a taken username (any case) is not available, and a second sign-up with it fails`
  - `a username outside 3–20 a–z0–9_ is rejected`
  - `owners can write and read their own records of every kind`
  - `a stranger reads none of another user's records, stats or photos`
  - `a pending request shares nothing`
  - `after accepting, a friend reads workout and exercise records and public_stats, but not profile, routine, plan or photo records, nor photo files`
  - `only the addressee can accept; the requester cannot accept their own request`
  - `either side can remove the friendship, and sharing stops`
  - `request_friend to someone who already asked you accepts it`
  - `request_friend returns not_found for an unknown username`
  - `no one can write another user's records or stats`
  - `synced_at is set by the server on every insert and update`
  - `delete_my_account removes the user, profile, records, stats and friendships`
  - `any signed-in user can search profiles by username; anon cannot`
- [ ] **Step 2: Run** `npx vitest run supabase/tests/db.test.ts`. Expected: FAIL (the migration file does not exist).
- [ ] **Step 3: Write the migration.** `security definer` functions set `search_path = public`. `delete_my_account` deletes from `auth.users where id = auth.uid()`, and every table references `auth.users(id) on delete cascade`. Records are readable by a friend when `kind in ('workout','exercise') and are_friends(auth.uid(), user_id)`.
- [ ] **Step 4: Run the tests again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(db): accounts, records, friends and photo bucket with access rules`.

### Task 2: Local outbox, edit stamps and owner in IndexedDB

**Files:**
- Modify: `src/data/db.ts`
- Create: `src/data/sync-store.test.ts`

**Interfaces:**
- Produces in `src/domain/types.ts`:
  ```ts
  type Kind = 'exercise' | 'workout' | 'routine' | 'plan' | 'profile' | 'photo'
  interface Change { kind: Kind; id: string; updatedAt: number; deleted: boolean; data: unknown | null }
  interface RemoteRow { kind: Kind; id: string; data: unknown | null; updatedAt: number; deleted: boolean; syncedAt: string }
  ```
- Produces in `db.ts`:
  - `pendingChanges(): Promise<Change[]>` — the outbox, with each item's current data, or `null` if deleted.
  - `clearPending(changes: Change[]): Promise<void>` — removes an entry only if its `updatedAt` still matches, so an edit made during a push stays queued.
  - `applyRemote(rows: RemoteRow[]): Promise<{ changed: boolean }>` — the merge rules from Global Constraints, without queuing.
  - `queueEverything(): Promise<void>` — stamps and queues every local item.
  - `getSyncMeta<K extends 'owner' | 'cursor'>(k: K): Promise<string | null>` and `setSyncMeta(k, v)`.
  - `clearAllLocal(): Promise<void>` — every store, including the outbox, stamps and session.
  - `mergeBackup(d: AppData): Promise<void>` — upserts and queues; never deletes.
- Item ids: `plan` uses its `date`; `profile` uses `'me'`.
- Stamps come from `Date.now()` at save time.

- [ ] **Step 1: Write the failing tests** in `src/data/sync-store.test.ts`:
  - `saving a workout queues it with its data; deleting queues a tombstone`
  - `saving the same item twice leaves one queued change with the later stamp`
  - `clearPending keeps an entry edited after the push started`
  - `applyRemote: a newer remote workout replaces the local one and queues nothing`
  - `applyRemote: an older remote workout is ignored`
  - `applyRemote: a remote tombstone deletes locally`
  - `applyRemote: profiles combine bodyweights by date and take other fields from the newer copy, and the merged result is queued if it differs from the remote`
  - `queueEverything queues every exercise, workout, routine, plan and the profile`
  - `mergeBackup adds and updates without deleting anything already there`
  - `clearAllLocal empties everything`
  - `a version-2 database opens as version 3 with its data intact`
- [ ] **Step 2: Run** `npx vitest run src/data/sync-store.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Version 3 adds stores `outbox` (key `${kind}:${id}`), `stamps` (same key, value `updatedAt`) and `sync` (key `owner` or `cursor`).
  - Each existing save and delete function becomes one transaction over its store plus `outbox` and `stamps`.
- [ ] **Step 4: Run it, then** `npm test`. Expected: PASS, with the existing db tests unchanged.
- [ ] **Step 5: Commit:** `feat(sync): local outbox, stamps and merge rules`.

### Task 3: Sync engine

**Files:**
- Create: `src/sync/engine.ts`
- Create: `src/sync/engine.test.ts`
- Create: `src/test/fakeCloud.ts`

**Interfaces:**
- Consumes everything Task 2 produces.
- Produces:
  ```ts
  interface Remote {
    push(userId: string, changes: Change[]): Promise<void>
    pull(userId: string, since: string | null): Promise<RemoteRow[]>
    subscribe(userId: string, onRows: (rows: RemoteRow[]) => void): () => void
  }
  type SyncStatus = { state: 'synced' | 'syncing' | 'offline' | 'error'; waiting: number }
  function createSync(opts: { remote: Remote; userId: string; onApplied: () => void; now?: () => number }): {
    start(): Promise<void>   // ownership check, first pull, listeners, live subscription
    stop(): void
    nudge(): void            // called after every local save; debounced 300 ms
    flush(): Promise<boolean> // push now; true when the outbox is empty afterwards
    status(): SyncStatus
    onStatus(cb: (s: SyncStatus) => void): () => void
  }
  ```
- Produces a fake: `fakeCloud()` returns `{ auth, remote, server }`, where `server` exposes rows for assertions and an `offline` switch.

**Ownership on `start()`:**
- owner is null → `queueEverything()`, then set owner = userId;
- owner differs → `clearAllLocal()`, then set owner;
- owner matches → nothing.

Then pull from the cursor and apply. The cursor becomes the maximum `syncedAt` seen.

- [ ] **Step 1: Write the failing tests** (fake timers for the debounce and the 30 s retry):
  - `first start with unowned local data uploads everything and records the owner`
  - `start as a different account clears local data, then pulls that account's rows`
  - `a save is pushed 300 ms after nudge`
  - `offline: the change stays queued, status is offline with waiting 1, and it is pushed when online fires`
  - `a failed push retries on the 30 s timer and on becoming visible`
  - `rows from the live subscription are applied and onApplied is called`
  - `two devices: device B's later edit wins on device A, and A does not push it back`
  - `flush resolves true once the server has every change`
- [ ] **Step 2: Run** `npx vitest run src/sync/engine.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Exponential back-off is capped at 30 s.
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sync): engine with push, pull, live updates and retry`.

### Task 4: Supabase adapter

**Files:**
- Create: `src/data/cloud.ts`
- Create: `src/data/cloud.test.ts`
- Modify: `package.json` (dependency `@supabase/supabase-js`)
- Modify: `src/test-setup.ts` (`vi.mock('./data/cloud', …)` with `fakeCloud()`, signed in as `test-user`, so existing App tests run signed in)

**Interfaces:**
- Produces:
  ```ts
  interface AuthUser { id: string; email: string; username: string }
  interface AuthApi {
    current(): Promise<AuthUser | null>
    onChange(cb: (u: AuthUser | null) => void): () => void
    signIn(email: string, password: string): Promise<void>                    // throws Error(message)
    signUp(email: string, password: string, username: string): Promise<'confirm' | 'signed-in'>
    resetPassword(email: string): Promise<void>
    signOut(): Promise<void>
    deleteAccount(): Promise<void>
    usernameAvailable(name: string): Promise<boolean>
  }
  export const cloud: { auth: AuthApi; remote: Remote }
  export function toRow(c: Change, userId: string): object      // record row for upsert
  export function fromRow(r: Record<string, unknown>): RemoteRow
  ```
- `updatedAt` travels as an ISO timestamp column (`updated_at`) and comes back as milliseconds.
- Password reset redirects to `location.origin + import.meta.env.BASE_URL`.

- [ ] **Step 1: Write the failing tests:**
  - `toRow/fromRow round-trip a change, including tombstones and the timestamp`
  - `signUp error text for a taken username reads "That username is taken"`
- [ ] **Step 2: Run** `npx vitest run src/data/cloud.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Upserts on `(user_id, kind, id)`.
  - `pull` uses `gt('synced_at', since)`, ordered by `synced_at`.
  - `subscribe` uses `channel().on('postgres_changes', { table: 'records', filter: 'user_id=eq.<id>' })`.
- [ ] **Step 4: Run it, then** `npm test`. Expected: PASS. All existing tests still pass under the mocked cloud.
- [ ] **Step 5: Commit:** `feat(cloud): Supabase auth and records adapter`.

### Task 5: Auth screens, gating, sync wiring and the Account section

**Files:**
- Create: `src/state/auth.tsx` (`AuthProvider`, `useAuth()` returning `{ user, auth, sync, status }`)
- Create: `src/screens/Auth.tsx`
- Create: `src/screens/auth-ui.test.tsx`
- Modify: `src/App.tsx`, `src/state/store.tsx`, `src/screens/Settings.tsx`, `src/screens/Home.tsx`, `src/main.tsx`

**Interfaces:**
- Consumes `cloud.auth`, `createSync` and `mergeBackup`.
- `StoreProvider` gains:
  - an `onSaved` prop, called after each action (it calls `sync.nudge()`);
  - `actions.reload()`, which re-reads IndexedDB and is called from `onApplied`.

**Flow:**
1. Intro (unchanged).
2. If there is no user, the Auth screen. Its tabs are "Sign in" and "Create account". If local data exists, it shows "Create an account to keep your data and add friends".
3. Then the existing Welcome profile setup, if there is no profile.
4. Then the app.

After "Create account", if confirmation is needed, show "Check your email to finish signing up." The Auth screen also has a "Forgot password" link.

**Account card in Settings:**
- email, `@username` and sync status text;
- **Sign out:** runs `flush()` first; if that fails, it confirms "3 changes haven't synced yet and will be lost. Sign out anyway?";
- **Delete account:** type DELETE to confirm, then `deleteAccount()` and `clearAllLocal()`;
- **Privacy note:** a sheet with plain text covering what is stored, who can see what (as decided), how to export or delete, and that Supabase hosts it.

**Home:** a small dot with an aria-label ("3 changes waiting to sync") only while `waiting > 0`.

**Restore:** `applyBackup` uses `mergeBackup`, and its confirmation copy says it adds and updates without deleting.

- [ ] **Step 1: Write the failing tests** (fake cloud):
  - `signed out, the app shows the auth screen after the intro`
  - `registering with a taken username shows "That username is taken" and makes no account`
  - `registering asks to check email when confirmation is on`
  - `signing in with existing local data keeps it and uploads it`
  - `Settings shows the account, and sign out with unsynced changes warns first`
  - `delete account needs DELETE typed, then returns to the auth screen with local data cleared`
  - `Home shows the waiting dot while offline after logging a set`
  - `restoring a backup while signed in keeps workouts that are not in the backup`
- [ ] **Step 2: Run** `npx vitest run src/screens/auth-ui.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** Styling follows the existing glass and ember language in `src/ui/*.css`.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: both pass.
- [ ] **Step 5: Commit:** `feat: sign in, register, sync status and account settings`.

### Task 6: Check in the app and hand over

- [ ] **Step 1:** `npm run dev`, phone viewport. Against the real project:
  - register a throwaway account (needs email; see the open question on the email sender);
  - otherwise check the auth screen, the error messages and offline queuing in the fake-backed tests only, and say so.
- [ ] **Step 2:** Final whole-branch review (fresh reviewer), one fix pass, then push `feat/accounts-sync` and open a PR stacked on PR 14.
