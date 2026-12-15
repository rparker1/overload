# Overload

A personal, gamified strength-training log. Log sets, earn XP and levels, see trend
predictions and next-session weight suggestions, and see where your lifts sit against
published population data.

Runs entirely in the browser. No account, no server: your data lives on your phone.

**Open it:** https://rparker1.github.io/overload/

## Install on iPhone

1. Open the link above in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch it from the home-screen icon. It works offline after the first load.

## Back up your data

Everything is stored on the device, in the browser's storage for this site. If you delete
the home-screen app or clear Safari's website data, it is gone.

- **Settings → Export** saves a `.json` file (use Files or AirDrop to keep it somewhere safe).
- **Settings → Import** restores one. Import replaces everything currently in the app.
- The Home screen nudges you if your last backup is more than 14 days old.

## How the numbers work

- **Estimated 1-rep max:** Epley formula, only from sets of 1–12 reps.
- **Predictions:** a logarithmic trend fitted to your best estimated max per session; needs at
  least 4 sessions over 14 days. The shaded band is ±2 standard errors.
- **Suggestions:** double progression — add reps until the top of the range, then add weight.
- **XP:** 10 per working set, 25 per workout, 50 per personal best, plus weekly streak and
  challenge bonuses. Level *n* needs `round(100 × (n − 1)^1.5)` total XP.
- **Rankings:** percentile against the source population for your sex, age and weight class.
  Where a source only publishes bands (e.g. push-ups), you get the band, not a percentile.
  Strength comparisons use competitive powerlifters' tested singles against your *estimated*
  max, so they are a stiff benchmark.

- **Muscle fatigue:** an estimate, not a measurement. Each working set in the last 7 days adds 1 to its main muscles and 0.5 to
  supporting ones, halving every 2 days; about 10 sets' worth shows fully red. Muscles come from the exercise guides.
- **Exercise guides:** drawings and instructions from [Everkinetic](https://github.com/everkinetic/data), CC BY-SA 4.0, recoloured for the dark theme.

Sources, licences and method: [docs/sources.md](docs/sources.md).

## Workouts and routines

The Workout tab shows today's plan (its muscles and exercise count) with a Start button, or a rest day. Below it, a week calendar: tap a day to see what you did or what's planned, or add a workout from scratch or from a routine. Routines are saved workouts (exercises, sets, optional weight and reps) that can repeat on chosen weekdays; a one-off plan for a day replaces the repeat.

Start puts the app into workout mode: a timer, your exercises and sets to tick off. Empty weights and reps are filled from the app's suggestion. The X top right finishes, pauses or deletes the workout. A paused workout shows a Resume bar above the menu and survives closing the app.

Finishing records when the workout started and finished and the time taken (pauses left out). They show with the date when you tap a trained day on the Workout tab, on the end-of-workout screen, and under each date in Progress → Sessions. Workouts logged before this have the date only.

On Finish, a workout not started from a routine offers to save it as one (the exercises you did, with weight and reps left open for the suggestions). A routine workout offers to update the routine if you added or removed exercises, added sets or marked sets as warm-ups, or beat a weight, rep count, time or distance the routine pins. Skipped sets don't count as a change. Close the prompt to go back to the workout.

When a set timer or rest runs out, the screen flashes as well as beeping (an iPhone on silent mutes the beep). Tap the flash to close it.

**Settings → Equipment** is your gym's kit: add anything missing (e.g. Smith machine) or remove what you don't have. The list drives the equipment filters in "Add an exercise" and the choices when you create one.

## Body tracking

Bodyweight is tracked from the value you enter at setup. Setup also asks which other measurements you want: waist, chest, arms, thighs, hips, body fat % or BMI (BMI asks for your height once and is worked out from your bodyweight). Change the list in Settings. See the trends under Progress → Body.

Pull-ups and dips take the total weight moved. The box starts at your bodyweight; add a belt and type the total. Only the added part is stored, so older sessions and rankings are unaffected.

## Develop

```bash
npm ci
npm run dev
npm test
npm run build
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml`.

Exercise guides are generated from a checkout of `everkinetic/data`:

```bash
node scripts/build-guides.mjs path/to/everkinetic/dist   # writes src/data/guides.json and public/guides/
```

Ranking tables for strength lifts are generated from the OpenPowerlifting bulk CSV:

```bash
node scripts/build-opl-tables.mjs path/to/openpowerlifting.csv   # writes src/data/rankings/opl.json
```
