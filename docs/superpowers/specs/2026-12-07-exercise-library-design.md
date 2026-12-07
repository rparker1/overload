# Exercise library, picker, exercise types and set timer — design

Date: 2026-12-07. Builds on `feat/weight-units` (PR 12), because both touch the same files.

## Intent

Ross wants Overload to ship with the exercises every gym app has, and to make adding one to a routine quick even when the list is long. Scrolling a long `<select>` is the problem being solved. Niche exercises stay possible, but through a "Create exercise" form rather than the built-in list. Each exercise needs a type so the app knows what to ask for: weight × reps, reps only, time, or distance + time. Time-based sets need a timer.

## Goals

- Around 60 built-in exercises, chosen from real usage data, each tagged with body part, equipment and type, and linked to an Everkinetic drawing and instructions where one exists.
- An "Add an exercise" pop-up with search and filter chips for body part and equipment, used everywhere an exercise is added: routine editor, day-plan editor and live workout.
- A "Create exercise" form inside that pop-up: name, type, body part, equipment, and an optional search of the 289 guides to attach a drawing.
- Four exercise types: weight × reps, reps only, time, distance + time.
- A set timer for time and distance + time sets.

## Non-goals

- A rest timer between sets. Ross did not ask for it.
- Ranks or milestones for the new exercises. No new suggestion logic: new weight, reps-only and time exercises get the existing suggestions by type automatically; distance exercises get none.
- Interval programmes (e.g. 8 × 30 s sprints as one block). A sprint is a time set; repeat sets cover intervals.
- Editing or deleting built-in exercises.

## Anti-goals

- Existing users lose or have to re-enter anything. All stored data stays valid; nothing is migrated.
- Clumsy library names ("Bench Press: Dumbbell (Incline, Hammer Grip)") in the main list.
- Shipping drawings whose licence is not CC BY-SA 4.0 Everkinetic. Exercises without one go without a drawing.

## Approaches considered

1. **Hand-picked list only.** Clean, but niche exercises have no drawing route.
2. **All 289 guides as the list.** Big, but duplicate-heavy, badly named, no cardio.
3. **Hand-picked first, guide library behind "Create exercise".** Chosen by Ross (2026-12-07). Common exercises one tap away; niche ones three taps, still with a drawing.

## Decisions Ross made

- kg stays default (PR 12). Both time-only and distance + time types (2026-12-07).
- Approach 3.
- Timer as played back and approved: play button on each time set; 3-second get-ready; counts down to a target and beeps at zero, logging the target; with no target it is a stopwatch and Stop logs the time; stopping early logs the actual time; distance + time uses the stopwatch and asks for distance on stop, then shows pace. Screen kept awake while running. Accepted limit: on iPhone, no vibration and no beep while locked; elapsed time stays correct because it is computed from the start timestamp.

## Data model

- `ExerciseType` gains `'distance'` (distance + time). The existing `'timed'` stays as "time".
- `Exercise` gains optional `muscle?: Muscle` (primary body part) and `equipment?: Equipment`. Optional so existing saved exercises stay valid.
  - `Muscle`: `chest | back | shoulders | biceps | triceps | quads | hamstrings | glutes | calves | core | full-body | cardio`.
  - `Equipment`: `barbell | dumbbell | machine | cable | bodyweight | kettlebell | band | cardio-machine | none`.
  - Filter chips use coarser groups for body part: Chest, Back, Shoulders, Arms (biceps, triceps), Legs (quads, hamstrings, glutes, calves), Core, Cardio.
- `WorkSet` gains `metres?: number`. Saved distance sets store time in `seconds` with `reps: 0`, matching how saved time sets already work (`tickToWorkSet`). In-progress sessions and plan items keep time in `reps`, as time sets do now.
- `SessionSet` gains `metres?: number | null`. `PlanItem` gains `metres?: number` (target distance).
- **Catalogue in code, not in the database.** `src/data/catalogue.ts` exports `CATALOGUE: Exercise[]`. The picker lists `CATALOGUE` merged with the user's own `data.exercises` (user's copy wins on id). Picking a catalogue exercise saves it to `data.exercises` the first time, so every existing screen keeps finding exercises the way it does now. Existing users therefore see the full list at once with no migration.
- The 9 current seed exercises keep their ids and appear in the catalogue with tags added. `SEED_EXERCISES` stays as the set a new install starts with.
- Backup import validation accepts the new type and optional fields; files exported before this change still import.

## Distance units

Builder's call, recorded here: distance follows the weight unit — kg users see km, lb users see miles. Stored in metres. Pace shown as min/km or min/mile.

## The built-in list

Chosen from StrengthLog's 2025 usage data (share of sets logged, 700,000+ users; https://www.strengthlog.com/most-popular-exercises/), covering every exercise in its all-users, men's and women's top-25 lists, plus staples for core, bodyweight and cardio. Guide ids are Everkinetic; "—" means no drawing exists.

| Body part | Exercise | Type | Equipment | Guide |
|---|---|---|---|---|
| Chest | Bench press (existing) | weight | barbell | 0042 |
| Chest | Incline bench press | weight | barbell | 0043 |
| Chest | Dumbbell bench press | weight | dumbbell | 0055 |
| Chest | Incline dumbbell press | weight | dumbbell | 0061 |
| Chest | Close-grip bench press | weight | barbell | 0049 |
| Chest | Machine chest press | weight | machine | 0066 |
| Chest | Cable chest fly | weight | cable | 0048 |
| Chest | Dumbbell fly | weight | dumbbell | 0056 |
| Chest | Pec deck | weight | machine | 0047 |
| Chest | Push-up (existing) | reps | bodyweight | 0077 |
| Chest | Dip (existing) | weight + bodyweight | bodyweight | 0054 |
| Back | Deadlift (existing) | weight | barbell | 0099 |
| Back | Lat pulldown | weight | cable | 0097 |
| Back | Pull-up (existing) | weight + bodyweight | bodyweight | 0087 |
| Back | Chin-up | weight + bodyweight | bodyweight | 0089 |
| Back | Barbell row (existing) | weight | barbell | 0298 |
| Back | Dumbbell row | weight | dumbbell | — |
| Back | Seated cable row | weight | cable | 0025 |
| Back | T-bar row | weight | machine | 0029 |
| Back | Straight-arm pulldown | weight | cable | 0092 |
| Back | Back extension | reps | bodyweight | 0103 |
| Back | Barbell shrug | weight | barbell | 0030 |
| Shoulders | Overhead press (existing) | weight | barbell | — |
| Shoulders | Dumbbell shoulder press | weight | dumbbell | 0012 |
| Shoulders | Machine shoulder press | weight | machine | 0003 |
| Shoulders | Arnold press | weight | dumbbell | 0006 |
| Shoulders | Lateral raise | weight | dumbbell | 0018 |
| Shoulders | Front raise | weight | dumbbell | 0010 |
| Shoulders | Rear delt fly | weight | dumbbell | 0032 |
| Shoulders | Face pull | weight | cable | — |
| Shoulders | Upright row | weight | barbell | 0014 |
| Arms | Barbell curl | weight | barbell | 0211 |
| Arms | Dumbbell curl | weight | dumbbell | 0223 |
| Arms | Hammer curl | weight | dumbbell | 0213 |
| Arms | Preacher curl | weight | barbell | 0239 |
| Arms | Cable curl | weight | cable | — |
| Arms | Tricep pushdown | weight | cable | 0205 |
| Arms | Rope pushdown | weight | cable | 0206 |
| Arms | Skull crusher | weight | barbell | 0183 |
| Arms | Overhead tricep extension | weight | dumbbell | 0173 |
| Legs | Squat (existing) | weight | barbell | 0122 |
| Legs | Front squat | weight | barbell | 0138 |
| Legs | Goblet squat | weight | dumbbell | — |
| Legs | Leg press | weight | machine | 0127 |
| Legs | Hack squat | weight | machine | 0123 |
| Legs | Romanian deadlift | weight | barbell | 0118 |
| Legs | Hip thrust | weight | barbell | — |
| Legs | Bulgarian split squat | weight | dumbbell | — |
| Legs | Lunge | weight | dumbbell | 0115 |
| Legs | Step-up | weight | dumbbell | 0137 |
| Legs | Leg extension | weight | machine | 0142 |
| Legs | Lying leg curl | weight | machine | 0117 |
| Legs | Seated leg curl | weight | machine | 0119 |
| Legs | Hip abduction | weight | machine | 0156 |
| Legs | Standing calf raise | weight | machine | 0282 |
| Legs | Seated calf raise | weight | machine | 0279 |
| Core | Plank (existing) | time | bodyweight | — |
| Core | Side plank | time | bodyweight | 0113 |
| Core | Crunch | reps | bodyweight | 0291 |
| Core | Cable crunch | weight | cable | 0288 |
| Core | Leg raise | reps | bodyweight | 0021 |
| Core | Ab rollout | reps | barbell | 0286 |
| Cardio | Treadmill run | distance + time | cardio-machine | — |
| Cardio | Outdoor run | distance + time | none | — |
| Cardio | Rowing machine | distance + time | cardio-machine | — |
| Cardio | Exercise bike | distance + time | cardio-machine | — |
| Cardio | Walk | distance + time | none | — |
| Cardio | Sprints | time | cardio-machine | — |
| Cardio | Elliptical | time | cardio-machine | — |
| Cardio | Stair climber | time | cardio-machine | — |
| Cardio | Skipping | time | none | — |
| Cardio | Burpee | reps | bodyweight | — |

Ids are kebab-case names (e.g. `lat-pulldown`). Weight exercises use the existing defaults: 8–12 reps, 2.5 kg step (5 lb for lb users, already handled).

## The picker

```
 Add an exercise                         ✕
 ┌──────────────────────────────────────┐
 │ 🔍 Search exercises                  │
 └──────────────────────────────────────┘
 Chest  Back  Shoulders  Arms  Legs  Core  Cardio      (scrolls sideways)
 Barbell  Dumbbell  Machine  Cable  Bodyweight  ...
 ──────────────────────────────────────────
 [img] Lat pulldown            Back · Cable      +
 [img] Seated cable row        Back · Cable      +
 ...
 ──────────────────────────────────────────
 + Create exercise
```

- Bottom sheet using the existing `Sheet` component.
- Search matches name, case-insensitive, any word order ("curl ham" finds Hammer curl).
- Chips filter by body part and equipment; one of each at a time, tap again to clear.
- List grouped by body part when no filter is set; the user's own exercises appear with the rest, marked "Yours".
- Row shows the guide drawing thumbnail when one exists.
- In the routine and plan editors: multi-select — tap to tick, then "Add 3 exercises". In live workout: single tap adds and closes. (Builder's call; makes building a routine fast.)
- Exercises already in the routine show a tick and can't be added twice.
- Empty result: "No match. Create “<search text>”" button that opens the create form with the name filled in.
- Replaces the `<select>` in `PlanEditor`, the list in `WorkoutMode`'s add sheet, and the add-exercise block in Settings (Settings keeps the list of the user's exercises plus a "Create exercise" button that opens the same form).

## Create exercise form

- Name (required, unique by id as now).
- Type: four large options with one-line explanations — "Weight and reps", "Reps only", "Time", "Distance and time".
- Body part and equipment: chip pickers, optional.
- "Find a drawing": the existing guide search moves here; picking a guide links it and fills type and body part if not already set.
- Save adds it to `data.exercises` and, when opened from the picker, selects it.

## Logging and the timer

- Weight and reps-only sets log as now.
- Time sets: row shows a seconds field and a play button. Timer behaviour as decided above.
- Distance sets: distance field (km or miles, two decimals) and time field (mm:ss), plus play button for the stopwatch. On stop, time fills in and the distance field takes focus. Pace shows under the set once both are filled.
- When the timer logs a time set, the set is ticked as done (same path as tapping the tick: saves, awards XP, record toast). Distance sets are filled in only; the user ticks once the distance is entered.
- If zero passes while the phone is locked or the app is closed, the set is ticked with the target time when the app is next opened.
- Pausing the workout pauses a running timer; resuming resumes it.
- One timer at a time; starting another stops the first and logs it.
- Timer state lives in the session (start timestamp and target) so it survives the app being backgrounded or reloaded.
- Beep: Web Audio short tone, created on the first tap so iOS allows it. Screen awake: Screen Wake Lock API where available, released on stop.

## History, progress, set labels

- Set label: time → "1:30"; distance → "5.00 km in 25:10 (5:02 /km)".
- Record for distance exercises: **longest distance** (Ross, 2026-12-07). It is the per-session metric that feeds the progress chart, record XP and the record toast. Pace is shown on every set and as a line on the progress screen, but is not a record. Time exercises: longest time (as plank now).
- Suggestions: none for distance; everything else keeps today's rules.
- Body part feeds the muscle fatigue map and plan muscle tags as a fallback when an exercise has no guide (builder's call: map each `Muscle` value to body-map regions). Cardio and full-body map to nothing.


## Images (Ross, 2026-12-07: drawings plus icons)

- Everkinetic line drawings for every exercise that has one. Fill the gaps as follows:
  - Front raise → 0033, lat pulldown → 0093 (underhand grip; nearest drawing), overhead press → 0004 (seated barbell press). Already bundled.
  - Chin-up, barbell row, dumbbell shoulder press, machine shoulder press, pec deck, cable curl: Everkinetic's original PNG drawings as kept on wger (wger.de exercise images 73/75, 84/90, 173/174, 195/196, 111/112, 19/20). CC BY-SA 3.0; author Everkinetic (machine shoulder press: wger.de). Recoloured to light lines on transparent by a script, like the SVGs. Credit added to Settings › Sources and `docs/sources.md`.
- Every other exercise without a drawing shows a Tabler icon (already a dependency, MIT) in the same tile, chosen by exercise or equipment: treadmill, bike, run, walk, stairs, jump rope, barbell/dumbbell fallback, stretching for core.
- Rejected: other wger images (user uploads labelled CC BY-SA but several appear copied from commercial sites; one broken; style clash).

## Constraints

- Offline PWA; no new network calls, no new dependencies.
- Guide drawings only from the bundled Everkinetic set; credit already in Settings and `docs/sources.md` (add the StrengthLog source for the list choice).
- UK English copy, sentence case.
- `npm test` and `npm run build` pass; new logic has tests.

## Left to the builder

- Exact styling of chips, rows and the timer, within the existing glass look.
- Thumbnail size and lazy loading.
- Component and file split.
