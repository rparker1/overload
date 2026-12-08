# Accounts, sync, friends and progress photos — design

Date: 2026-12-08. Status: draft for Ross's approval.

## Intent

Ross wants to open Overload up to his friends. That needs:

- accounts (register, log in);
- everyone's data kept safely in the cloud;
- a profile and social side tied into the ranks, XP and records;
- progress photos taken in the app and stored.

The app must keep working in a gym with no signal, and stay a quick, private training log first.

## Decisions Ross made

- **Backend:** his existing Supabase project "Overload" (ref `rnpddlsqaogwtjinmole`, his personal org, free plan).
  - The GitHub integration applies `supabase/migrations/` when he merges to `main`.
  - The app uses the publishable key only.
- **Friends** see ranks, PRs and workouts. Photos and bodyweight stay private.
- **Friendship** is request and accept. Strangers see nothing.
- **Data:** phone-first, with an active sync layer that gets every change to the cloud at the earliest possible moment.

## Goals

1. **Accounts.**
   - Register with email, password and a unique username; log in; reset the password; sign out; delete the account.
   - On first sign-in, data already on the phone is uploaded to that account.
2. **Sync.**
   - Every saved change is queued locally and pushed straight away. If offline, it goes the moment the app has a connection.
   - Changes made on another device arrive while the app is open (live updates) and whenever it is opened or brought back to the front.
   - Logging a set never waits on the network.
3. **Friends.**
   - Search by username, send a request, accept or decline, remove a friend.
   - A friends' leaderboard by level and XP, and by rank for each lift.
   - A friend's profile shows their level, ranks, PRs and recent workouts.
   - A "recent from friends" list shows their latest workouts.
4. **Profile.**
   - Your own public card: username, display name, level, ranks, PRs and recent workouts. This is exactly what friends see.
5. **Progress photos.**
   - Take one with the camera or pick one from the library, with a date.
   - Shrunk on the phone and stored privately in the cloud.
   - Shown as a dated grid; any photo can be opened full size or deleted.
6. **Privacy basics.**
   - A short plain-English privacy note.
   - Account deletion that removes everything.
   - Data export already exists as the backup.

## Non-goals (first version)

- Likes, comments, chat, notifications.
- Public profiles.
- Google or Apple sign-in.
- Syncing a workout that is in progress across devices; it stays on the device that started it, and only finished sets sync.
- Side-by-side photo comparison.
- Syncing while the app is fully closed. iOS doesn't allow web apps to sync in the background, so changes go the next time it is opened.

## Anti-goals (a failure even if it works)

- A stranger, or a friend, seeing bodyweight, date of birth, measurements or photos.
- A workout logged offline being lost or silently overwritten.
- The workout screen slowing down or blocking because of the network.
- The admin (secret) key in the app or the repo.

## Constraints

- Hosting stays GitHub Pages (static files). The app talks to Supabase directly, and database access rules decide who sees what.
- **Supabase's built-in email sender** only delivers to members of Ross's Supabase organisation, at 2 emails an hour. Friends' sign-up confirmations and password resets need a custom email sender (see open questions).
- **Free plan limits:**
  - the project pauses after 7 days unused;
  - 1 GB of file storage;
  - email rate limits apply once a custom sender is set.
- **UK data protection:** Ross becomes responsible for friends' personal data. The project's region should be checked; EU/UK is preferable.
- **Adds one dependency:** `@supabase/supabase-js`.

## Approaches considered

1. **Phone-first, synced item by item — chosen.** The phone's own database stays the main copy. Each saved item (exercise, workout, routine, plan, profile, photo record) is also a row in Supabase, and the newest edit wins per item. Logging works offline, and friends' views read the same rows.
2. **Whole-backup sync.** One backup blob per person. Cheapest to build, but a second device can overwrite a whole workout, and friends' views still need a separate published summary.
3. **Cloud only.** Needs signal to log a set and means rewriting storage. Ruled out.

## Design

### Data in Supabase

| Table | Columns | Who can read | Who can write |
|---|---|---|---|
| `profiles` | `id` (auth user), `username` (unique, 3–20 chars, a–z 0–9 _), `display_name`, `created_at` | any signed-in user (needed for search) | owner |
| `public_stats` | `user_id`, `level`, `xp`, `ranks` (per lift: label and percentile), `prs` (per lift: best value and date), `updated_at` | owner and accepted friends | owner |
| `records` | `user_id`, `kind`, `id`, `data` (JSON), `updated_at` (client time of the edit), `deleted`, `synced_at` (server time, set by trigger) | owner; accepted friends only where `kind` is `workout` or `exercise` | owner |
| `friendships` | `requester`, `addressee`, `status` (`pending`/`accepted`), `created_at` | either party | requester creates pending; addressee accepts; either deletes |

Notes on the tables:

- `records` keys: primary key (`user_id`, `kind`, `id`); `kind` is one of `exercise`, `workout`, `routine`, `plan`, `profile`, `photo`.
- `friendships` keys: primary key (`requester`, `addressee`); a request to someone who has already asked you is accepted instead.
- **Private kinds** are readable by the owner only: `profile` (DOB, bodyweights, measurements, units), `routine`, `plan` and `photo`.
- **Rank results are computed on the phone**, where the bodyweight is, and only the results are published to `public_stats`. Bodyweight itself never leaves the private `profile` record.
- **Storage:** a private bucket, `progress-photos`, with files at `{user_id}/{photo_id}.jpg`. Only the owner can read, write or delete.
- **Account deletion:** a `delete_my_account()` database function removes the user and, through cascades, all their rows. The app deletes the user's photo files first.
- **Migrations:** every table, rule and function lives in `supabase/migrations/`. Nothing is changed by hand in the dashboard.

### Sync on the phone

- **Outbox.**
  - Every save or delete in `src/data/db.ts` also writes an outbox entry (`kind`, `id`, `updatedAt`, `deleted`), in the same IndexedDB transaction, so a change can't be saved without being queued.
  - Deletes become tombstones.
  - This needs IndexedDB schema version 3, with an `outbox` store and a `photo-queue` store.
- **Push.** The outbox is pushed as a batch upsert:
  - 300 ms after a save;
  - on `online`;
  - when the app comes to the front;
  - after sign-in;
  - every 30 s while anything is waiting, with back-off after errors.

  Entries are removed only after the server confirms.
- **Pull.**
  - On sign-in, app open and coming to the front, fetch the owner's rows changed since the last `synced_at` cursor.
  - While the app is open, a Supabase live-updates subscription on the owner's `records` brings other devices' changes in at once.
- **Merge.** For each incoming row, keep the copy with the later `updated_at`; a tombstone deletes locally. Pulled changes are not re-queued.
- **Ownership.**
  - The phone records which account its data belongs to.
  - First sign-in with unowned local data: the data is uploaded to that account.
  - A different account signing in: the local data is cleared and that account's data is pulled.
  - Sign-out first finishes pushing (or warns that unsynced changes would be lost), then clears local data.
- **Public stats.** After any change to workouts, profile or exercises, the app recomputes level, XP, ranks and PRs and upserts `public_stats`, at most once every 10 s.
- **Status.** A small sync indicator in Settings, and a quiet dot on Home when changes are waiting: "Synced", "Syncing…", or "Offline — 3 changes waiting".
- **Seams for testing.** The sync engine talks to the server through a small `Remote` interface, so tests run against a fake. Only `src/data/supabase.ts` imports `@supabase/supabase-js`.

### Screens

- **Sign in / Register** after the welcome intro:
  - email, password, username;
  - "Forgot password";
  - "Check your email" after registering.

  An existing local-only user sees "Create an account to keep your data and add friends". Their data is uploaded after sign-up.
- **Rank tab → "Rank & friends":**
  - the existing rank view;
  - a friends' leaderboard (level/XP, with a lift picker for ranks);
  - "Recent from friends";
  - "Add friend" (username search, send request);
  - incoming requests to accept or decline.
- **Profile:** a card at the top of Settings, also opened from the leaderboard for any friend. It shows display name, @username, level, ranks, PRs and the 10 most recent workouts. Your own card includes "This is what friends see".
- **Settings → Account:** email, sync status, sign out, delete account (typed confirmation), privacy note.
- **Progress → Body → Photos:**
  - a "Take photo" button (camera, or pick from library);
  - a dated grid, tap to view full size, delete.

### Photos

- **Capture:** `<input type="file" accept="image/*" capture="environment">`.
- **Shrinking:** resized on the phone to 1600 px on the long side and saved as JPEG at 0.8 quality. Re-encoding drops the location and other camera data.
- **Offline:** the file is kept in `photo-queue` until uploaded, and shown from there meanwhile.
- **Viewing:** other devices view through short-lived signed links.

### Testing

- Sync engine: unit tests against the fake `Remote`. Offline queue, retry, merge, tombstones, ownership switch.
- Screens: Testing Library, as now.
- Access rules: a script, `scripts/check-rls.mjs`, signs up two test accounts against the real project after the first merge and checks that:
  - neither can read the other's private kinds, photos or stats before they are friends;
  - after accepting, workouts, exercises and stats are readable;
  - private kinds and photos still aren't.

  Ross runs it, or approves running it, once per migration that touches access rules.

### Delivery

Three PRs, each usable on its own, stacked on PR 14:

1. Accounts and sync.
2. Friends, profiles and leaderboard.
3. Progress photos.

## Open questions for Ross

1. **Email sender for sign-ups and password resets:**
   - (a) custom SMTP from a domain he owns through a provider's free tier;
   - (b) his Gmail with an app password;
   - (c) turn off email confirmation, which means no password resets by email.
2. **Project region:** confirm it in Supabase → Settings → General.

## Calls made after the builder check (Ross can overrule)

- **An account is required.** After the welcome intro the app asks you to register or sign in; there is no local-only mode once this ships. Ross's existing phone data is uploaded on his first sign-in. Why: it's a social app, and one mode halves the states to build and test.
- **Phone data meets an account that already has cloud data:** merge item by item, newest edit wins. The profile record is merged field by field, and bodyweight and measurement entries are combined by date rather than one list replacing the other. Nothing local is thrown away.
- **Restoring a backup while signed in** adds and updates items, both on the phone and in the cloud. It never deletes cloud items missing from the backup. The confirmation says so.
- **Access rules are tested before merge, not after.** The migration runs in the test suite against an in-memory Postgres (PGlite), with stand-ins for Supabase's `auth` and `storage`. Every privacy rule has a test, and it re-runs on every change. This replaces the after-merge script, which couldn't sign up test accounts while the built-in email sender is restricted.

## Left to the builder

Exact copy, layout and styling within the existing design language; batch sizes; back-off timings; how the leaderboard lift picker looks.
