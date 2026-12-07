# Overload Gym App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A personal, offline, installable gym tracker with XP/levels, lift predictions, next-weight suggestions and cited rankings, styled and animated to match `design/mockups.html`.

**Architecture:** Static single-page app. Pure TypeScript domain functions (`src/domain/`) hold every calculation and are unit-tested; a small IndexedDB layer (`src/data/`) stores one `AppData` object's parts; React screens (`src/screens/`) read derived values from one context. Deployed to GitHub Pages by an Actions workflow.

**Tech Stack:** Vite, React 19, TypeScript, Motion for React (`motion`), `idb`, `vite-plugin-pwa`, `@fontsource/lexend`, `@fontsource/lexend-exa`, `@tabler/icons-react`, Vitest + `fake-indexeddb` + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-07-gym-app-design.md` (read it with this plan) · visual reference `design/mockups.html`.

## Global Constraints

- Repo `rparker1/overload`, **public**; commits as `Ross Parker <rossp318@gmail.com>` (repo-local git config only).
- GitHub Pages at `https://rparker1.github.io/overload/` → Vite `base: '/overload/'`.
- No server, no runtime network requests: fonts and icons bundled; workout data never leaves the device.
- Units kg. Weights displayed to 0.5 kg; e1RM to 0.5 kg; percentages to whole numbers.
- e1RM = Epley `kg × (1 + reps/30)`, reps 1–12 only; reps = 1 → kg.
- Warm-up sets: no XP, no PR, ignored by e1RM, predictions, suggestions and volume.
- Every ranking table carries `source.citation`, `population`, `year`; no table without a verified source. Band sources show the band, never a percentile.
- Colours `#09090A` base, `#FF4A1C` accent, `#FF8A50` light accent; Lexend Exa (300) for headings/numbers, Lexend for body.
- Animate only `transform`/`opacity`; honour `prefers-reduced-motion` (fades ≤150 ms).
- UK English in all copy.

## Review Focus

1. **Import of a bad or foreign backup file** → app must reject it with a message and leave existing data untouched (Task 3 test `importJson rejects…`).
2. **Exercise with one session, or sessions all on one day** → prediction shows "not enough data yet", never NaN/Infinity (Task 2 test `fitTrend returns null…`).
3. **Value beyond the ends of a ranking table** → "above 99th"/"below 1st", never extrapolated (Task 5 test `rank clamps…`).
4. **Profile missing (no sex/DOB/bodyweight)** → rankings and bodyweight-loaded lifts show "add your profile", not a crash or a wrong number (Task 5 test `rank returns needs-profile…`; Task 2 test `sessionMetric without bodyweight…`).
5. **Deleting or editing a past workout** → XP, PRs and level recompute from scratch (Task 4 test `xp is derived…`).

---

### Task 1: Scaffold, toolchain, deploy pipeline

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `.github/workflows/pages.yml`, `.gitignore`, `README.md`
- Move in: `docs/`, `design/mockups.html` (already exist)
- Test: `src/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` (vitest run), `npm run build` (→ `dist/`), CSS custom properties in `tokens.css`: `--bg`, `--accent`, `--accent-2`, `--text`, `--muted`, `--faint`, `--glass-bg`, `--glass-border`, `--radius-card: 22px`, `--font-num`, `--font-body`.

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts`; add deps listed in Tech Stack; `git init`, set local `user.name`/`user.email`.
- [ ] **Step 2:** `vite.config.ts`: `base: '/overload/'`, `VitePWA({ registerType: 'autoUpdate', manifest: { name: 'Overload', short_name: 'Overload', display: 'standalone', background_color: '#09090A', theme_color: '#09090A', icons: [192, 512 PNG + maskable] } })`, vitest `environment: 'jsdom'`.
- [ ] **Step 3:** `index.html`: `viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`, apple-touch-icon.
- [ ] **Step 4:** Write `smoke.test.ts` asserting `1 + 1 === 2`; run `npm test` → PASS; `npm run build` → exits 0.
- [ ] **Step 5:** `pages.yml` from GitHub's standard Vite Pages workflow: on push to `main`, `npm ci && npm test && npm run build`, `actions/upload-pages-artifact` (`dist`), `actions/deploy-pages`.
- [ ] **Step 6:** Commit `chore: scaffold Overload`.

### Task 2: Types, e1RM, session metric, trend and projection

**Files:**
- Create: `src/domain/types.ts`, `src/domain/strength.ts`, `src/domain/predict.ts`
- Test: `src/domain/strength.test.ts`, `src/domain/predict.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  type Sex = 'male' | 'female'
  interface Profile { sex: Sex; dob: string; bodyweights: { date: string; kg: number }[]; weeklyTarget: number; lastBackup?: string }
  type ExerciseType = 'weighted' | 'bodyweight-reps' | 'timed'
  interface Exercise { id: string; name: string; type: ExerciseType; addBodyweight?: boolean; repMin: number; repMax: number; incrementKg: number }
  interface WorkSet { id: string; exerciseId: string; kg: number; reps: number; seconds?: number; done: boolean; warmup: boolean }
  interface Workout { id: string; date: string /* YYYY-MM-DD */; sets: WorkSet[] }
  interface AppData { version: 1; profile: Profile | null; exercises: Exercise[]; workouts: Workout[] }
  ```
- Produces (`strength.ts`): `e1rm(kg: number, reps: number): number | null`; `bodyweightOn(profile: Profile | null, date: string): number | null` (latest entry on or before date, else earliest); `workingSets(w: Workout, exerciseId: string): WorkSet[]` (done && !warmup); `sessionMetric(w: Workout, ex: Exercise, profile: Profile | null): number | null` (weighted → best e1RM with load = kg + (addBodyweight ? bodyweight : 0), null if bodyweight needed but missing; bodyweight-reps → best reps; timed → best seconds); `roundTo(x: number, step: number): number`.
- Produces (`predict.ts`): `interface Trend { a: number; b: number; se: number; firstDay: number; lastDay: number; n: number }`; `fitTrend(points: { day: number; value: number }[]): Trend | null`; `project(t: Trend, day: number): { mid: number; lo: number; hi: number }`; `dayNumber(date: string): number` (days since 1970-01-01 UTC).

- [ ] **Step 1: Failing tests** — `e1rm(100, 5)` ≈ 116.67; `e1rm(100, 1) === 100`; `e1rm(100, 13) === null`; `e1rm(100, 0) === null`; warm-up and undone sets ignored by `sessionMetric`; pull-up (`addBodyweight`) at 80 kg bodyweight + 10 kg × 5 → `e1rm(90, 5)`; **`sessionMetric without bodyweight` returns null for `addBodyweight` exercise**; `fitTrend` on points from `value = 100 + 5·ln(d+1)` at d = 0, 7, 14, 21, 28 recovers a ≈ 100, b ≈ 5, se ≈ 0; **`fitTrend returns null` for 3 points, for 4 points spanning 13 days, and for 4 points on one day**; `project` at day 56 of that trend → mid ≈ 100 + 5·ln(57), lo < mid < hi.
- [ ] **Step 2:** Run `npx vitest run src/domain` → FAIL (modules missing).
- [ ] **Step 3:** Implement. `fitTrend`: requires n ≥ 4 and lastDay − firstDay ≥ 14; x = ln(day − firstDay + 1); ordinary least squares; `se = sqrt(SSR / (n − 2))`. `project`: mid = a + b·x; lo/hi = mid ∓ 2·se. *shortcut: band ignores parameter uncertainty, upgrade to a proper prediction interval if bands look too narrow with few points.*
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: strength maths and trend projection`.

### Task 3: Storage, seed data, backup import/export

**Files:**
- Create: `src/data/db.ts`, `src/data/seed.ts`, `src/data/backup.ts`
- Test: `src/data/backup.test.ts`, `src/data/db.test.ts`

**Interfaces:**
- Consumes: `AppData`, `Exercise`, `Workout`, `Profile` (Task 2).
- Produces: `loadAll(): Promise<AppData>` (seeds exercises on first run); `saveWorkout(w: Workout)`, `deleteWorkout(id: string)`, `saveExercise(e: Exercise)`, `saveProfile(p: Profile)`, `replaceAll(d: AppData)`: all `Promise<void>`; `requestPersist(): Promise<boolean>`; `exportJson(d: AppData): string`; `importJson(text: string): AppData` (throws `ImportError` with a user-facing `message`); `SEED_EXERCISES: Exercise[]`.
- DB: name `overload`, version 1, stores `profile` (key `'me'`), `exercises` (keyPath `id`), `workouts` (keyPath `id`, index `date`).
- Seed: bench-press, squat, deadlift, overhead-press, barbell-row (weighted, 8–12, 2.5 kg), pull-up and dip (weighted, `addBodyweight`, 5–12, 2.5 kg), push-up (bodyweight-reps, repMin/repMax/incrementKg 0), plank (timed, same zeros).

- [ ] **Step 1: Failing tests** — round-trip `importJson(exportJson(d))` deep-equals `d`; **`importJson rejects`** non-JSON, `version !== 1`, a workout with negative kg, a set referencing an unknown exercise id, with distinct messages; `db.test.ts` (fake-indexeddb): `loadAll()` on empty DB returns `SEED_EXERCISES` and `profile: null`; save → load returns the workout; `replaceAll` leaves no stale workouts.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with `idb`. Validation is hand-written type guards (no schema library). `replaceAll` runs in one transaction so a failure leaves old data intact.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: IndexedDB storage and backup`.

### Task 4: Suggestions, XP, levels, challenges

**Files:**
- Create: `src/domain/suggest.ts`, `src/domain/xp.ts`
- Test: `src/domain/suggest.test.ts`, `src/domain/xp.test.ts`

**Interfaces:**
- Consumes: Task 2 types and `workingSets`, `sessionMetric`, `roundTo`.
- Produces: `interface Suggestion { kg: number | null; targetReps?: number; targetSeconds?: number; reason: string }`; `suggestNext(ex: Exercise, history: Workout[] /* newest first, containing ex */): Suggestion | null`.
- Produces: `type XpKind = 'set' | 'pr' | 'workout' | 'streak' | 'challenge'`; `interface XpEvent { kind: XpKind; xp: number; date: string; label: string }`; `computeXp(d: AppData, today: string): { total: number; events: XpEvent[] }`; `levelFor(total: number): { level: number; into: number; needed: number }`; `interface Challenge { id: string; label: string; xp: number; progress: number /*0–1*/; done: boolean }`; `weeklyChallenges(d: AppData, weekStart: string): Challenge[]`; `isoWeekStart(date: string): string` (Monday).
- Values: set 10, PR 50, workout 25, streak 100 (ISO week with ≥2 workouts), challenges "Beat last week's volume" 75 and "Train {weeklyTarget} times" 100. Level n reached at `round(100 × (n − 1)^1.5)` cumulative XP (level 1 at 0). PR = working set whose metric beats every earlier set of that exercise; the first-ever session of an exercise is not a PR. Volume = Σ load × reps over weighted working sets.

- [ ] **Step 1: Failing tests** — suggest: all sets at 12 on 80 kg (8–12, 2.5) → kg 82.5, reason contains "+2.5 kg"; mixed → kg 80, targetReps = best + 1 (≤ repMax); two sessions each with a set < 8 → kg `roundTo` down of 80 × 0.95 to 2.5 = 75; never below 0; push-up best 20 → targetReps 21; plank best 60 s → targetSeconds 65; no history → null. XP: one workout of 3 working sets + 1 warm-up → 3×10 + 25 = 55; second session that beats the first → +50 once; two workouts in one ISO week → +100; `levelFor(0)` → level 1, `levelFor(100)` → level 2, `levelFor(283)` → level 3; **`xp is derived`**: removing a workout from `AppData` lowers `total` by exactly its events.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement as pure functions over `AppData`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: suggestions, XP and levels`.

### Task 5: Rankings — engine and verified data

**Files:**
- Create: `src/domain/rank.ts`, `src/data/rankings/index.ts`, `src/data/rankings/*.json` (only verified), `scripts/build-opl-tables.mjs`, `docs/sources.md`
- Test: `src/domain/rank.test.ts`, `scripts/build-opl-tables.test.mjs`

**Interfaces:**
- Produces:
  ```ts
  interface RankTable { id: string; exerciseId: string; kind: 'percentile' | 'bands'; sex: Sex; ageMin?: number; ageMax?: number; weightClassKg?: number | 'open'; population: string; source: { citation: string; year: number; url?: string }; points?: [value: number, percentile: number][]; bands?: { min: number; label: string }[] }
  type RankResult = { status: 'needs-profile' } | { status: 'no-source' }
    | { status: 'percentile'; percentile: number; clamp: 'above' | 'below' | null; table: RankTable }
    | { status: 'band'; label: string; index: number; count: number; table: RankTable }
  rank(tables: RankTable[], ex: Exercise, profile: Profile | null, value: number, today: string): RankResult
  ipfClass(sex: Sex, bodyweightKg: number): number | 'open'
  ```
- IPF classes — men 59, 66, 74, 83, 93, 105, 120, open; women 47, 52, 57, 63, 69, 76, 84, open.

- [ ] **Step 1: Failing tests** — linear interpolation between points; **`rank clamps`** below first point → `clamp: 'below'`, above last → `'above'`; band lookup returns the highest band whose `min ≤ value`; table picked by sex, age band, weight class; **`rank returns needs-profile`** when profile null; `no-source` when no table matches.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat: ranking engine`.
- [ ] **Step 6: Source research.** For push-ups and plank, find published norms; record in `docs/sources.md` exact citation, table, population, year, and whether it is percentile or band. Accept only sources whose figures can be read directly (publication or official page). Unverifiable → no JSON for that exercise.
- [ ] **Step 7: OpenPowerlifting.** Confirm the licence on openpowerlifting.org/data and record it in `docs/sources.md`. Only if it permits reuse: download the CSV bundle to a scratch path outside the repo; `build-opl-tables.mjs <csv>` filters `Equipment = Raw`, `Date` within 5 years of build date, valid `Best3SquatKg` / `Best3BenchKg` / `Best3DeadliftKg` > 0, keeps each lifter's best per lift and class, emits points at percentiles 1, 5, 10…95, 99 per sex × IPF class × lift. Test with a 20-row fixture CSV asserting dedupe and a known percentile. Commit only the emitted JSON.
- [ ] **Step 8:** Commit `data: verified ranking tables and sources`.

### Task 6: Design system components

**Files:**
- Create: `src/ui/Glass.tsx`, `src/ui/Ring.tsx`, `src/ui/TickBar.tsx`, `src/ui/Gauge.tsx`, `src/ui/TrendChart.tsx`, `src/ui/BandMeter.tsx`, `src/ui/RollingNumber.tsx`, `src/ui/Nav.tsx`, `src/ui/motion.ts`
- Test: `src/ui/ui.test.tsx`

**Interfaces:**
- Produces: `Glass({ glow?: boolean; className?; children })`; `Ring({ value: number /*0–1*/; size: number; children })`; `TickBar({ value: number /*0–1*/ })`; `Gauge({ value: number /*0–1*/ })`; `TrendChart({ history: { day: number; value: number }[]; projection?: { day: number; mid: number; lo: number; hi: number }[] })`; `BandMeter({ index: number; count: number })`; `RollingNumber({ value: number; decimals?: number })`; `Nav({ tab: Tab; onChange(t: Tab) })` with `type Tab = 'home' | 'log' | 'progress' | 'rank' | 'settings'`; `motion.ts` exports shared `spring`, `stagger`, `fadeRise` variants and `useReducedMotionSafe()`.

- [ ] **Step 1: Failing tests** — `TrendChart` with 1 point renders without NaN in any `d`/`cx` attribute; `Ring` clamps value > 1 and < 0; `Nav` calls `onChange('rank')` on the trophy button and every button has an `aria-label`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement, copying sizes, colours and effects from `design/mockups.html`. Draw-in via Motion `pathLength`; nav highlight via shared `layoutId`.
- [ ] **Step 4:** Run → PASS; open dev server, compare against mockups side by side.
- [ ] **Step 5:** Commit `feat: glass design system`.

### Task 7: App state and screens

**Files:**
- Create: `src/state/store.tsx`, `src/screens/Welcome.tsx`, `Home.tsx`, `Log.tsx`, `Progress.tsx`, `Rank.tsx`, `Settings.tsx`; Modify: `src/App.tsx`
- Test: `src/screens/flow.test.tsx`

**Interfaces:**
- Consumes: everything above.
- Produces: `StoreProvider`, `useStore(): { data: AppData; derived: { xp; level; challenges; metricsByExercise }; actions: { saveWorkout; deleteWorkout; saveProfile; saveExercise; importBackup(text: string): Promise<void>; markBackedUp(): Promise<void> } }`.

- [ ] **Step 1: Failing test** — render `App` on empty DB → Welcome shows; complete profile → Home shows "Level 1"; log one set on Log → Home XP shows 35 (10 + 25).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement screens per the spec's Screens list and mockups. Log pre-fills from `suggestNext`; Progress uses `fitTrend`/`project` with "Not enough data yet" fallback; Rank shows each `RankResult` status with its source line; Settings: profile, exercises, export (downloads `overload-backup-YYYY-MM-DD.json`, updates `lastBackup`), import (confirm dialog, then `replaceAll`), and a "last backup N days ago" line shown on Home if > 14 days.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: screens and state`.

### Task 8: Motion pass

**Files:**
- Modify: screens and `src/ui/*`; Create: `src/ui/LevelUp.tsx`, `src/ui/XpFloat.tsx`, `src/ui/Toast.tsx`, `src/screens/WelcomeIntro.tsx`

- [ ] **Step 1:** Implement each moment in the spec's Motion section: welcome overload bloom + letter stagger + morphing setup cards; tab transitions with `AnimatePresence mode="wait"`; card stagger; draw-ins; rolling numbers; set tick ripple + "+10 XP" float; PR glow + banner; level-up overlay with ≤40 transform-only particles.
- [ ] **Step 2:** Test: with `matchMedia('(prefers-reduced-motion: reduce)')` mocked true, `LevelUp` renders no particle elements.
- [ ] **Step 3:** Manual check on iPhone (Safari, added to home screen): no dropped frames visible on tab switch and level-up; Reduce Motion on → fades only.
- [ ] **Step 4:** Commit `feat: motion`.

### Task 9: Publish

- [ ] **Step 1:** `gh repo create rparker1/overload --public` (using the `rparker1` token, without switching the machine's active account); add remote; push `main`.
- [ ] **Step 2:** Enable Pages with source "GitHub Actions" (`gh api -X POST repos/rparker1/overload/pages -f build_type=workflow`).
- [ ] **Step 3:** Watch the workflow to green; open `https://rparker1.github.io/overload/` → app loads; reload with network off → still loads.
- [ ] **Step 4:** README: what it is, "Add to Home Screen" steps, backup advice, data sources link.
