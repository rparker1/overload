# Workout tab, routines and workout mode — design (approved by Ross 2026-12-07)

**Why:** the Log tab is a bare set logger. Ross wants to plan training (routines, a weekly calendar) and run a session in a focused mode, the way dedicated gym apps work.

## Goals
- **Workout tab** (nav "Log" renamed "Workout"):
  - Today card: today's plan, the muscles it works, exercise count, Start. No plan → "Rest day", still offers to start from scratch. A paused workout → Resume.
  - 7-day calendar (Mon–Sun, arrows/swipe for other weeks). Numbers highlighted when a day has a workout or plan. Tapping a day slides its detail out underneath: what was done (past) and/or what's planned. Today/future empty days offer **Add Workout** → from scratch or from a routine.
  - Routines: list, create, edit, delete.
- **Routines:** name, exercises, optional repeat weekdays. Each exercise: number of sets (Claude's addition, default 3), optional weight, optional reps. While filling one in, a hint shows the last session ("Last: 100 kg × 8"). Tapping an exercise name opens its history.
- **Workout mode:** full screen, nav hidden. Elapsed timer at the top, exit (X) top right. Exercises with set rows (weight, reps, tick). Ticking saves the set (XP and PR banner as before). Add set, add exercise, tap set number for warm-up, guide button. Exit asks: Finish / Pause / Delete (delete confirms).
- **Paused:** orange "Resume workout" bar above the nav on every tab. Survives closing the app.

## Non-goals
Rest timer, supersets, reordering exercises by drag, per-set different targets in a routine, notifications.

## Approaches
- Session state: (a) planned-but-unticked sets stored inside the day's `Workout` with `done: false`; (b) a separate persisted **session** record, only ticked sets written to `Workout`. **Picked (b):** workouts stay "what was done"; stats, XP and backups never see half-finished plans; delete only removes this session's sets.
- Storage for routines/plans: (a) profile fields (as the body tracker did); (b) new IndexedDB stores (db version 2). **Picked (b):** routines and plans aren't profile data, and plans are keyed by date.

## Data
- `PlanItem { exerciseId; sets; kg?; reps? }` — `kg` is the number the user sees (total weight for pull-ups/dips); `reps` is seconds for timed exercises.
- `Routine { id; name; items: PlanItem[]; repeat: number[] }` — ISO weekdays, 1 = Monday.
- `Plan { date; name; items; routineId? }` — one-off for a date; overrides a repeating routine; **empty items = rest day override**.
- `Session { date; name; startedAt; elapsedMs; runningSince: number | null; items: { exerciseId; sets: SessionSet[] }[] }`, `SessionSet { id; kg; reps; seconds?; warmup; done }` — `kg` as shown (total for bodyweight lifts); converted to added weight when ticked.
- Workout mode is open exactly when a session exists and `runningSince` is set; paused when `runningSince` is null.
- IndexedDB v2 adds `routines`, `plans`, `meta` (session). Backups carry routines and plans (still version 1; older backups import). The session is not backed up and is cleared by an import.

## Claude's calls
- Which plan shows for a date: one-off plan, else the first routine repeating on that weekday.
- A set's weight/reps in workout mode: routine value, else "Suggested today", else last session, else empty.
- Inputs lock once a set is ticked; untick to edit.
- Finish drops unticked sets (they were never saved). Delete removes the session's ticked sets.
- Past days can't get a new plan; only today and future.
- A workout runs on the date it started, even past midnight.

## Build order
1. Domain: `schedule.ts` (planFor, weekday, startSession, elapsed, lastLabel) + tests.
2. Storage: db v2 upgrade (+ test that v1 data survives), store actions, backup validation + tests.
3. Workout mode + resume bar in App; port the old Log tests (flow, PR-once, pull-up total weight, guide button).
4. Workout tab: Today card, calendar + day panel + Add Workout, routines list, editor sheet, history sheet; tests.
5. On-screen check at iPhone size; README; PR stacked on PR 3.
