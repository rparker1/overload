# Exercise library, picker, exercise types and set timer — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship ~70 built-in exercises with drawings or icons, a search-and-filter "Add an exercise" picker, a "Create exercise" form with four exercise types, and a set timer.

**Architecture:** A built-in catalogue lives in code (`src/data/catalogue.ts`) and is merged with the user's saved exercises at read time; picking a catalogue exercise saves it, so every existing screen keeps reading `data.exercises`. A new `'distance'` exercise type stores metres on the set and time in `seconds`. The timer's state lives on the session so it survives backgrounding.

**Tech Stack:** Vite 8, React 19, TypeScript, motion/react, @tabler/icons-react, idb, Vitest + Testing Library + fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-07-exercise-library-design.md`

## Global Constraints

- Branch `feat/exercise-library`, based on `feat/weight-units` (PR 12). Never push `main`; never force-push.
- No new dependencies. Offline only: no runtime network calls.
- All stored data stays valid; old backups still import. No migration.
- Weights stored in kg, distances in metres, times in seconds. Display follows the profile unit: kg → km, lb → miles.
- Images: Everkinetic drawings only (bundled SVGs, plus the six wger-hosted Everkinetic PNGs named in the spec). Everything else gets a Tabler icon.
- UK English, sentence case. `npm test` and `npm run build` both pass before any push.

## Review Focus

1. A backup exported before this change (no `muscle`, `equipment`, `metres`) imports unchanged — Task 1 test.
2. Ticking a distance set with no distance or no time shows an error and saves nothing — Task 2 test.
3. Creating an exercise whose name matches a catalogue exercise ("Lat pulldown") is refused with "already exists", not saved as a duplicate — Task 5 test.
4. An lb user logs 3.10 miles and history shows 3.10 mi (round-trip through metres, no drift) — Task 1 test.
5. A time-set timer that passes zero while the app is closed ticks the set with the target on reopen — Task 6 test.

---

### Task 1: Types, units and backup validation

**Files:** Modify `src/domain/types.ts`, `src/domain/units.ts`, `src/data/backup.ts`. Test `src/domain/units.test.ts`, `src/data/backup.test.ts`.

**Interfaces — Produces:**
- `ExerciseType = 'weighted' | 'bodyweight-reps' | 'timed' | 'distance'`
- `Muscle = 'chest'|'back'|'shoulders'|'biceps'|'triceps'|'quads'|'hamstrings'|'glutes'|'calves'|'core'|'full-body'|'cardio'`
- `Equipment = 'barbell'|'dumbbell'|'machine'|'cable'|'bodyweight'|'kettlebell'|'band'|'cardio-machine'|'none'`
- `Exercise.muscle?: Muscle`, `Exercise.equipment?: Equipment`, `Exercise.icon?: string` (Tabler icon key, Task 4)
- `WorkSet.metres?: number`; `SessionSet.metres?: number | null`; `PlanItem.metres?: number`
- In `units.ts`: `distUnit(u: WeightUnit): 'km' | 'mi'`; `toMetres(v: number, u: WeightUnit): number`; `fromMetres(m: number, u: WeightUnit): number`; `fmtDistance(m: number, u: WeightUnit): string` (2 dp, e.g. `'5.00 km'`); `fmtDuration(s: number): string` (`'1:30'`, `'1:02:05'`); `fmtPace(seconds: number, metres: number, u: WeightUnit): string` (`'5:02 /km'`); `parseDuration(text: string): number | null` (accepts `'90'`, `'1:30'`, `'1:02:05'`). Mile = 1609.344 m exactly.

- [ ] **Step 1: Failing tests** in `units.test.ts`: `fmtDistance(5000,'kg') === '5.00 km'`; `fmtDistance(toMetres(3.1,'lb'),'lb') === '3.10 mi'`; `fmtDuration(90) === '1:30'`; `fmtDuration(3725) === '1:02:05'`; `fmtPace(1510, 5000, 'kg') === '5:02 /km'`; `parseDuration('1:30') === 90`; `parseDuration('abc') === null`. In `backup.test.ts`: an export with an exercise `{ type: 'distance', muscle: 'cardio', equipment: 'cardio-machine' }` and a set with `metres: 5000, seconds: 1500` imports; the existing pre-change fixture still imports.
- [ ] **Step 2:** `npx vitest run src/domain/units.test.ts src/data/backup.test.ts` → FAIL (exports missing / type rejected).
- [ ] **Step 3:** Implement. In `backup.ts` accept `'distance'`, and optional `muscle`/`equipment`/`icon` strings and `metres` ≥ 0.
- [ ] **Step 4:** Same command → PASS; `npx tsc -b` clean.
- [ ] **Step 5:** Commit `feat: distance exercise type and distance/time formatting`.

### Task 2: Logging rules for distance

**Files:** Modify `src/domain/schedule.ts` (`firstSet`, `tickToWorkSet`, `lastTopSet`), `src/domain/strength.ts` (`sessionMetric`), `src/domain/suggest.ts`, `src/screens/common.tsx` (`setLabel`). Test `src/domain/schedule.test.ts`, `src/domain/strength.test.ts`.

**Interfaces — Consumes:** Task 1 types and formatters. **Produces:** `tickToWorkSet` returns `{ kg: 0, reps: 0, seconds, metres }` for distance; `sessionMetric` returns max `metres` for distance; `setLabel` for distance returns `'5.00 km in 25:10 (5:02 /km)'`, for timed returns `fmtDuration(seconds)`.

- [ ] **Step 1: Failing tests:** distance set `{ metres: 5000, reps: 1510 }` → `tickToWorkSet` gives `{ metres: 5000, seconds: 1510, reps: 0, kg: 0 }`; `{ metres: null, reps: 1510 }` → `null`; `{ metres: 5000, reps: null }` → `null`; seconds limit 86 400 for distance; `sessionMetric` of a workout with 3000 m and 5000 m sets → 5000; `suggestNext` for a distance exercise → `null`; `firstSet` for a distance plan item `{ metres: 5000 }` → `{ metres: 5000, reps: null, kg: null }`; `setLabel` distance string as above.
- [ ] **Step 2:** `npx vitest run src/domain` → FAIL.
- [ ] **Step 3:** Implement. `lastTopSet` sorts by `metres` too. Timed label change must keep existing tests meaningful — update their expected text from `'60 s'` to `'1:00'` only where the label is asserted.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: log distance sets, longest distance is the record`.

### Task 3: Catalogue, filtering and body-map fallback

**Files:** Create `src/data/catalogue.ts`, `src/data/catalogue.test.ts`. Modify `src/data/seed.ts` (seed entries gain `muscle`/`equipment`), `src/domain/fatigue.ts` (`regionsFor`).

**Interfaces — Produces:**
- `CATALOGUE: Exercise[]` — every row of the spec's table, ids kebab-case of the name; the 9 seed ids unchanged (`bench-press`, `squat`, `deadlift`, `overhead-press`, `barbell-row`, `pull-up`, `dip`, `push-up`, `plank`). Weight rows: `repMin 8, repMax 12, incrementKg 2.5`; "weight + bodyweight" rows: `addBodyweight: true, repMin 5`; reps/time/distance rows: `repMin 0, repMax 0, incrementKg 0`. `guideId` per the spec's table, with the spec's image substitutions (front raise `0033`, lat pulldown `0093`, overhead press `0004`).
- `BODY_GROUPS: { key: 'chest'|'back'|'shoulders'|'arms'|'legs'|'core'|'cardio'; label: string; muscles: Muscle[] }[]` (arms = biceps+triceps; legs = quads, hamstrings, glutes, calves; cardio = cardio + full-body).
- `EQUIPMENT_LABELS: Record<Equipment, string>`.
- `allExercises(saved: Exercise[]): (Exercise & { custom: boolean })[]` — catalogue order, saved copy wins on id, then saved exercises not in the catalogue marked `custom: true`.
- `filterExercises(list, { q, group, equipment }): same[]` — every word of `q` must appear in the name (case-insensitive, any order); `group`/`equipment` optional.
- `regionsFor` falls back to `MUSCLE_REGIONS[ex.muscle]` when no guide and no `NO_GUIDE` entry; cardio/full-body → `null`.

- [ ] **Step 1: Failing tests:** `CATALOGUE` ids unique and ≥ 70; every guideId exists in `guides.json`; `filterExercises(all, { q: 'curl ham' })` names `['Hammer curl']`; `{ group: 'back', equipment: 'cable' }` gives Lat pulldown, Seated cable row, Straight-arm pulldown; a saved custom "Sled push" appears with `custom: true`; a saved `bench-press` with changed `repMax` replaces the catalogue one; `regionsFor({ id:'x', muscle:'glutes', ... }, [])` has primary `['gluteal']`.
- [ ] **Step 2:** `npx vitest run src/data/catalogue.test.ts src/domain/fatigue.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat: built-in exercise catalogue with body part and equipment`.

### Task 4: Drawings and icons

**Files:** Create `scripts/recolour-png.mjs` (+ test `scripts/recolour-png.test.mjs`), `public/guides/wger-<id>.png` ×12, `src/ui/ExerciseThumb.tsx`. Modify `src/data/catalogue.ts` (the six wger images), `src/data/guides.ts`, `docs/sources.md`, `src/screens/Settings.tsx` sources list.

**Interfaces — Produces:**
- `Exercise.images?: string[]` — file names under `public/guides/` that override the guide's images (used by the six wger-sourced exercises; they keep a `guideId` only where Everkinetic text exists).
- `recolourPixels(rgba: Uint8Array): Uint8Array` — luminance → alpha: output colour `#F4F4F5`, alpha = `255 - luminance` (white sheet becomes transparent, dark line becomes opaque light line). PNG decode/encode via `node:zlib` (8-bit RGB/RGBA, non-interlaced; throw on anything else).
- `<ExerciseThumb ex guides size />` — shows the first image (exercise `images` → guide images) or a Tabler icon from `ICONS[ex.icon ?? equipment fallback]`: treadmill → `IconTreadmill`, bike → `IconBike`, run → `IconRun`, walk → `IconWalk`, stairs → `IconStairs`, rope → `IconJumpRope`, rowing → `IconRipple`, stretch → `IconStretching`, fallback by equipment (`barbell`/`dumbbell`/`machine`/`cable` → `IconBarbell`, `bodyweight` → `IconStretching`, `cardio-machine` → `IconTreadmill`, `none` → `IconRun`).

- [ ] **Step 1: Failing tests:** `recolourPixels` of `[255,255,255,255, 0,0,0,255]` gives alpha 0 then 255 with colour `F4F4F5`; `ExerciseThumb` for Lat pulldown renders an `img` whose src ends `0093-relaxation.svg`; for Treadmill run renders the treadmill icon (`svg` with class `tabler-icon-treadmill`); for Pec deck renders `wger-111.png`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the script; fetch the 12 PNGs (wger image ids 73, 75, 84, 90, 173, 174, 195, 196, 111, 112, 19, 20 — URLs in the spec's source list) with `curl` into a scratch folder, run `node scripts/recolour-png.mjs <in> public/guides/wger-<id>.png`. Look at two outputs on the dark background before committing. Add the credit: "Everkinetic exercise drawings via wger.de, CC BY-SA 3.0" (machine shoulder press: "wger.de, CC BY-SA 3.0").
- [ ] **Step 4:** Run → PASS; `npm run build` passes (PNG sizes listed in build output; each should be under 60 KB — if not, note it).
- [ ] **Step 5:** Commit `feat: drawings or icons for every built-in exercise`.

### Task 5: Picker and create-exercise form

**Files:** Create `src/ui/ExercisePicker.tsx`, `src/ui/CreateExercise.tsx`, `src/screens/picker-ui.test.tsx`. Modify `src/screens/Workout.tsx` (`PlanEditor`), `src/screens/WorkoutMode.tsx` (add sheet), `src/screens/Settings.tsx` (exercise block), `src/ui/workout.css`.

**Interfaces — Consumes:** `allExercises`, `filterExercises`, `BODY_GROUPS`, `EQUIPMENT_LABELS`, `ExerciseThumb`, `actions.saveExercise`. **Produces:**
- `<ExercisePicker mode="multi" | "single" exclude={string[]} onPick={(exs: Exercise[]) => void} onClose />` — saves any catalogue exercise not yet in `data.exercises` before calling `onPick`.
- `<CreateExercise initialName onCreated={(ex: Exercise) => void} onClose />` — type cards (labels exactly "Weight and reps", "Reps only", "Time", "Distance and time"), body part and equipment chips, guide search (moved from Settings), refuses a name whose id exists in `allExercises` with "`<name>` already exists."

- [ ] **Step 1: Failing UI tests:** in the routine editor, tap "Add an exercise", tap chip "Back", chip "Cable", tick Lat pulldown and Seated cable row, tap "Add 2 exercises" → both rows appear in the editor; reopening the picker shows them ticked and disabled; search "landmine press" shows `Create "landmine press"`, which opens the form with the name filled; creating "Lat pulldown" shows "Lat pulldown already exists."; creating "Sled push" as Distance and time adds it to the routine; in a live workout, tapping one exercise adds it and closes the sheet.
- [ ] **Step 2:** `npx vitest run src/screens/picker-ui.test.tsx` → FAIL.
- [ ] **Step 3:** Implement with the existing `Sheet`. Remove the `<select>` from `PlanEditor`, the plain list from `WorkoutMode`, and the add block from Settings (Settings keeps the list of the user's exercises and gains a "Create exercise" button). Routine editor rows for distance exercises show a target distance field (label `km`/`mi`) and a time field instead of weight/reps. Update the existing tests that used the old `<select aria-label="Add exercise">`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: exercise picker with search and filters, create exercise form`.

### Task 6: Set timer and distance logging in a live workout

**Files:** Create `src/ui/SetTimer.tsx`, `src/domain/timer.ts`, `src/domain/timer.test.ts`, `src/screens/timer-ui.test.tsx`. Modify `src/domain/types.ts` (`Session.timer`), `src/screens/WorkoutMode.tsx`, `src/ui/workout.css`.

**Interfaces — Produces:**
- `Session.timer?: { setId: string; target: number | null; elapsedMs: number; runningSince: number | null; readyUntil: number }` (`readyUntil` = start + 3000 ms; time before it is not counted).
- `timerSeconds(t, now): number` — whole seconds counted after the get-ready; `timerDone(t, now): boolean` — target set and reached.
- Pausing the workout pauses the timer (`runningSince: null`, `elapsedMs` banked); resuming restarts it.
- On every render tick, if `timerDone` → set `reps = target`, tick the set through the existing `toggle` path, clear `timer`, beep. Stop → `reps = timerSeconds`, tick for time sets; for distance sets fill `reps` and focus the distance field, no tick.
- Beep: one `AudioContext` created on the first play tap, 880 Hz, 200 ms. Wake lock: `navigator.wakeLock?.request('screen')`, released when the timer clears; failures ignored.
- Distance rows: distance input (`aria-label="<name> set <n> distance (km|mi)"`), time input (`aria-label="<name> set <n> time"`, `mm:ss` via `parseDuration`), pace shown once both are filled.

- [ ] **Step 1: Failing tests:** `timerSeconds` ignores the first 3 s; paused timer doesn't advance; with fake timers, Plank set with target 60: tap play, advance 63 s → set ticked with 60 s and a workout saved; closed-app case: session saved with a timer whose `runningSince` is 70 s ago and target 60 → rendering `WorkoutMode` ticks it at 60; stop at 42 s with no target logs 42; Treadmill run: play, advance 1513 s (3 s ready + 1510), Stop → time field shows 25:10 and the set is not ticked; type distance 5 → pace "5:02 /km" shows; tick → saved with `metres: 5000, seconds: 1510`; ticking with no distance shows "Enter the distance and time first".
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: set timer for time and distance sets`.

### Task 7: Progress, review and history for the new types

**Files:** Modify `src/screens/Progress.tsx` (`unit`, `fmt`), `src/screens/WorkoutReview.tsx` (`metric`), `src/screens/Workout.tsx` (`last`, `HistorySheet` use `setLabel`), `docs/sources.md`. Test `src/screens/progress-distance.test.tsx`.

**Interfaces — Consumes:** Task 1 formatters, Task 2 metric.
- Progress for distance: headline value is longest distance (`fmtDistance`), and a second line "Best pace <fmtPace>" over sets of at least 1 km (1 mi for lb users). Time exercises show `fmtDuration`.
- Review: distance records read "5.20 km longest distance"; time "1:30 longest hold".

- [ ] **Step 1: Failing tests:** Progress for a user with two treadmill sessions (3 km, 5.2 km) shows "5.20 km" and "Best pace"; review after a 5.2 km run following a 5 km best lists Treadmill run as a record.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; add the StrengthLog source (list choice) and wger credit to `docs/sources.md`.
- [ ] **Step 4:** `npm test` and `npm run build` → PASS.
- [ ] **Step 5:** Commit `feat: progress and review for distance and time exercises`.

### Task 8: Check in the app and open the PR

- [ ] Serve `npm run build` output (`npx vite preview --port 4182`), mobile viewport: build a routine through the picker with filters, create a custom distance exercise, run a plank timer to zero, log a treadmill run in lb mode. Screenshot each.
- [ ] Push `feat/exercise-library` with the rparker1 credential helper; open the PR against `main` noting it contains PR 12's commits until that merges.
