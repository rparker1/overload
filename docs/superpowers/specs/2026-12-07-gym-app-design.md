# Gym app — design

Date: 2026-12-07 · Owner: Ross (personal project, `rparker1` GitHub) · Status: draft for approval

## Intent

A personal gym tracker that turns training into a numbers game. Ross logs sets; the app turns
them into XP and levels, predicts where each lift is heading, suggests the next session's
weight, and tells him where he stands against a published population ("push-ups: top 10% of
men aged 30–39"). Single user — Ross — on his iPhone, launched from the home screen.

Look and feel: the two "Rift" reference mockups — near-black background, one orange accent
(about `#FF4A1C`), large numerals, rounded dark cards, pill-shaped bottom nav, tick-mark
progress bars, semicircle gauge. **Style only**: the Rift name and logo belong to another
designer and are not used. Working name: **Overload** (builder's call; trivially renamed).

## Goals

1. Log a workout fast at the gym: pick exercise → enter weight × reps per set → done.
   Works offline.
2. XP and levels earned from training, shown on the home screen with a level bar.
3. Per-exercise prediction: estimated one-rep max (e1RM) trend and a projected value
   4 and 8 weeks out, with a range, not a single falsely precise figure.
4. Next-session weight suggestion per exercise.
5. Percentile ranking against a **named, cited** population for each exercise that has one.
6. Backup: export all data to a JSON file, import it back.

## Non-goals

- Steps, calories burned, nutrition, heart rate. The mockups show them, but a web app on iOS
  cannot read Apple Health, and manual entry of those is not what this app is for.
- Accounts, login, cloud sync, multiple users, social leaderboards.
- App Store distribution.
- An "AI" coach. "Recommended" means the rules below, labelled honestly.

## Anti-goals (would make it a failure even if it works)

- **Invented or unsourced ranking figures.** Every percentile table carries its source
  (publication, table, population, year) in the code and on screen. If a source cannot be
  verified, that exercise shows no ranking — never a guess.
- Ranking a gym-goer against an unsuitable population without saying so (e.g. competitive
  powerlifters presented as "the world").
- Logging that is slower than a notes app. If it takes more than a few taps per set, it has
  failed.
- Losing data silently.

## Constraints

- Static site, no server. Hosted on GitHub Pages from a **public** repo on `rparker1`
  (decided). Workout data never leaves the phone; only the code is public.
- Installed via Safari "Add to Home Screen": needs a web app manifest, icons, and a service
  worker for offline use.
- Data in the browser's IndexedDB. Request persistent storage (`navigator.storage.persist()`).
  Home-screen web apps are the safest place for data on iOS, but clearing Safari data or
  losing the phone loses it — hence export/import, and a "last backup N days ago" nudge.
- Units: kg, metric throughout.
- Commits as `rossp318@gmail.com`.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **Picked** | Small framework web app, data on the phone only, JSON backup | Offline, no login, no running cost. Data loss risk covered by export. |
| | Same plus cloud database sync | Survives a lost phone, but login, extra service and more failure points — not worth it for one user. |
| | Single hand-written HTML page, no build | Least setup; becomes hard to change once there are several screens, charts and maths. |

Ross picked the first, with a public repo on GitHub Pages.

## How it works

### Data

- **Profile:** sex, date of birth, bodyweight (kg, dated history). Needed for rankings.
- **Exercise:** id, name, type (`weighted` | `bodyweight-reps` | `timed`), rep range for
  suggestions (default 8–12), weight increment (default 2.5 kg; 1 kg for small lifts).
  Seeded with a short list (bench press, squat, deadlift, overhead press, barbell row,
  pull-up, push-up, plank); user can add more.
- **Workout:** date, list of sets. **Set:** exercise, weight kg (for bodyweight exercises:
  *added* weight, default 0), reps (or seconds), done flag, warm-up flag.
- **Warm-up sets** (one tap to mark): earn no XP, never count as a PR, and are ignored by
  e1RM, predictions and suggestions. *(Builder's call.)*
- **XP ledger:** derived from workouts, not stored separately, so it can't drift.

### XP and levels (builder's call, tune later)

- Per completed set: 10 XP. Personal record (new best e1RM or best reps): +50 XP.
- Per workout completed: +25 XP. Weekly streak (≥2 workouts in a calendar week): +100 XP.
- Level n needs `100 × n^1.5` XP cumulative (rounded). Level bar shows XP to next level.
- "Challenges" card from the mockup = small weekly targets generated from the user's own
  numbers (e.g. "beat last week's bench volume"), each worth fixed XP.

### Predictions

- e1RM per set by the Epley formula: `w × (1 + reps/30)` for reps ≤ 12, matching the top of
  the default rep range; sets above 12 reps excluded (formula unreliable there). For weighted
  pull-ups/dips, `w` = bodyweight on that date + added weight. Session e1RM = best set.
  Shown everywhere as "estimated max", never as a tested max. *(Builder's call.)*
- Trend: least-squares fit of session e1RM against `ln(days since first session + 1)` —
  progress slows over time, so a log curve, not a straight line. Needs ≥ 4 sessions over
  ≥ 14 days; below that, show "not enough data yet".
- Projection at +4 and +8 weeks with a band from the fit's residual standard error.
  Shown as "about X kg (range Y–Z)".
- Bodyweight exercises: same method on best reps per session.

### Next-weight suggestion (double progression)

- If every working set last session hit the top of the rep range → add one increment.
- If any set fell below the bottom of the range two sessions running → drop 5–10%
  (one or two increments).
- Otherwise → same weight, aim for +1 rep.
- Shown with its reason in one line ("all sets hit 12 last time → +2.5 kg").
- Pull-ups and dips are weighted exercises whose load is bodyweight + added weight, rep
  range 5–12: the double-progression rule above moves them to added weight once every set
  hits 12, and their e1RM stays inside the 12-rep cut-off. Push-ups (bodyweight-reps):
  target last session's best reps + 1. Plank (timed): target last best + 5 s. Predictions
  for push-ups and plank use best reps / best seconds per session. *(Builder's call.)*

### Rankings

- One percentile table per exercise per sex per age band, stored as data files with a
  `source` block (citation, population, year, URL if any).
- Candidate sources for the builder to verify, not yet confirmed:
  - Push-ups, plank / bodyweight: published fitness norms tables by age and sex
    (e.g. Canadian Society for Exercise Physiology, ACSM).
  - Barbell lifts (squat, bench, deadlift only): OpenPowerlifting public data. Population is
    **competitive lifters**, so the label must say "vs competitive powerlifters". Comparison
    group *(builder's call)*: raw (unequipped) entries, last 5 years, filtered by sex and IPF
    bodyweight class, best result per lifter. His figure is his estimated max, labelled
    "estimated" — a tested single would rank him lower or higher. Percentiles are computed once
    by a local script and committed as small tables; the raw dataset is never in the repo or
    the app. Builder must confirm the data licence permits this before use.
- Display: "Top 12% · push-ups · men 30–39 · source: …". Interpolate between table points;
  never extrapolate beyond them (show "above 99th" / "below 1st").
- **Where a source only gives rating bands** (e.g. "Good", "Very good" by age and sex), show
  the band with its source — "Very good · push-ups · men 30–39 · source: …" — never a
  percentile derived from it. *(Ross's decision.)* Data files support both kinds:
  `kind: "percentile"` (value → percentile points) and `kind: "bands"` (cut-offs → labels).
  Only the cut-off figures and a citation go in the public repo, not reproduced tables.

### Visual language

Reference build: `design/mockups.html` (four screens). The app must match it.

- **Glass panels:** semi-transparent cards (white at 3–11% over a gradient) with
  `backdrop-filter: blur(22px) saturate(170%)`, a 1 px white-9% border and a top inner
  highlight. Orange light sources (blurred blobs) sit behind them so the glass has something
  to refract. Corner radius about 22 px; pills fully rounded.
- **Type:** Lexend Exa, light weight, for headings and every number (wide, airy numerals);
  Lexend for labels and body. Units small and muted beside the number. Bundle the fonts
  with the app — no runtime requests to Google, so it works offline.
- **Colour:** near-black `#09090A` base, one accent `#FF4A1C` (light `#FF8A50`) with glow
  on the active state only. Text white; secondary at 58%; faint at 30%.
- **Data visuals:** level ring with gradient arc; ruler-tick bars with a glowing marker; a
  semicircle gauge with needle; gradient-fill bars with hatched remainder; trend chart with
  gradient area, dashed projection and shaded range; five-segment band meter for ratings.
- **Chrome:** iOS-style status area respected (safe-area insets), floating glass bottom nav
  of circular buttons with the active one filled orange.
- Icons: Tabler outline set, bundled.

### Motion (added at Ross's request: "gorgeous animations, premium feel")

Choreography is the builder's call within these rules; the moments below are required.

- **Welcome (first launch, no profile yet):** dark screen, an orange overload glows up from a
  point and blooms behind the logo; the name fades up letter by letter; then a three-step
  profile setup (sex → date of birth → bodyweight) whose cards slide and morph between
  steps; it ends with the level ring drawing itself in at "Level 1".
- **Screen changes:** content eases out and the next screen rises in (opacity + ~12 px
  travel, spring timing). The orange highlight in the bottom nav slides between buttons
  rather than jumping.
- **Entrances:** cards stagger in (~40 ms apart). Rings, gauges, tick markers and chart
  lines draw themselves in; numbers roll up to their value.
- **Logging a set:** button press squashes slightly; the tick fills orange with a ripple;
  "+10 XP" floats up and fades. A personal record pulses the card's glow and drops a
  "+50 XP" banner from the top.
- **Level up:** full-screen moment — ring completes, the level number flips over, a short
  burst of overload particles; tap to dismiss.
- **Every button** has press feedback.
- **Rules:** animate only `transform` and `opacity` (never the blur itself) so it holds
  60 fps on iPhone; if the phone's "Reduce Motion" setting is on, everything becomes short
  fades. No haptics — iPhone web apps can't trigger them reliably.
- Library: Motion for React (springs, layout and shared-element transitions).

### Screens (from the mockups)

1. **Home:** greeting, level + XP bar, this week's numbers (workouts, sets, volume),
   active-minutes-style gauge reused for weekly sessions vs target, top ranking card.
2. **Log:** today's workout; add exercise, add sets, suggested weight pre-filled.
3. **Progress:** per-exercise chart of e1RM history + projection band, PR list.
4. **Challenges / Rank:** weekly challenges with XP, percentile cards per exercise.
5. **Settings:** profile, exercises, export/import backup, last-backup date.

## Left to the builder

- Framework choice within "small and modern" (e.g. Preact or React with Vite), chart
  implementation (hand-drawn SVG is fine), service-worker tooling.
- Exact visual tokens, icons, the name.
- Seed exercise list details.
- Unit tests for the maths (e1RM, fit, projection, suggestion, XP, percentile lookup) —
  required; UI tests optional.
- GitHub Actions workflow to build and publish to Pages.
