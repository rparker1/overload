# Ranking data sources

Every ranking the app shows comes from one of these. Nothing is estimated or extrapolated.
Research notes, including sources considered and rejected, were checked on 2026-12-07.

## Barbell lifts — OpenPowerlifting
- **Data:** https://openpowerlifting.gitlab.io/opl-csv/ (bundle `openpowerlifting-latest.zip`, snapshot 2026-12-05).
- **Licence:** "All competition data available on this website are contributed to the Public Domain." Attribution requested, not required.
- **Built by:** `node scripts/build-opl-tables.mjs <csv>` → `src/data/rankings/opl.json`. Raw (no supportive gear) entries only, meets in the last 5 years, valid lifts > 0, best result per lifter per lift, grouped by sex and IPF weight class, minimum 100 lifters per table.
- **Population caveat:** competitive powerlifters, not the general public. Your figure is an *estimated* max from rep sets; theirs are tested singles. The app labels both.

## Push-ups — CSEP-PATH rating bands (men only)
- **Source:** Canadian Society for Exercise Physiology, *CSEP-PATH Resource Manual*, 2nd ed., 2019. Read via the American Council on Exercise reprint marked "Reprinted with permission": https://www.acefitness.org/images/webcontent/assets/certification/ace-answers/forms/pt/36_Push-up_Assessment_Protocol.pdf
- **What it is:** five rating bands by age (15–69). Not percentiles, so the app shows the band only.
- **Women not included:** CSEP's women's bands are for knee push-ups; applying them to full push-ups would mislead.

## Plank — Strand et al. 2014 (ages 18–25 only)
- **Source:** Strand SL, Hjelm J, Shoepe TC, Fajardo MA. "Norms for an Isometric Muscle Endurance Test." *J Hum Kinet* 2014;40:93–102. doi:10.2478/hukin-2014-0011 (CC BY 3.0). Table 2, by sex.
- **Population:** 471 US college students. The authors do not extend the norms to other ages, so the app applies them to ages 18–25 only.

## Considered and not used
- US Army Fitness Test push-up points: a scoring scale, not a population distribution.
- ACSM, Cooper Institute, YMCA push-up tables: not readable from a primary source.
- "Percentile" tables on fitness websites: estimated from band boundaries, not measured.

## Exercise guides

- **Everkinetic exercise data** — illustrations (start and end poses) and step-by-step instructions for 289 exercises.
  Source: https://github.com/everkinetic/data (`dist/`, last updated February 2022).
  Licence: Creative Commons Attribution-ShareAlike 4.0 (https://github.com/everkinetic/data/blob/main/LICENSE.md).
  Changes made: drawings recoloured for a dark background (white sheet removed, lines lightened) by `scripts/build-guides.mjs`.
  The recoloured drawings in `public/guides/` and the text in `src/data/guides.json` are therefore shared under CC BY-SA 4.0.
- **Everkinetic drawings kept on wger** — six exercises whose Everkinetic guide has no SVG (chin-up, barbell row, dumbbell shoulder press,
  machine shoulder press, pec deck, cable curl) use Everkinetic's original PNG drawings as hosted by wger: https://wger.de/api/v2/exerciseimage/
  (image ids 73, 75, 84, 90, 173, 174, 111, 112, 19, 20; machine shoulder press 195, 196 drawn by wger.de in the same style and credited to wger.de in the app).
  Licence: CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). Changes made: recoloured for a dark background and shrunk by
  `scripts/recolour-png.mjs`; shared on under CC BY-SA 3.0.
- Other wger images were rejected: user uploads labelled CC BY-SA, but several appear copied from commercial fitness sites.
- Exercises with no drawing show an icon from Tabler Icons (MIT, already a dependency).
- Rejected: free-exercise-db images (scraped from third-party sites, unknown licence); WorkoutX/ExerciseDB/MuscleWiki
  (terms forbid storing or redistributing media, or could not be verified).

## Body map

- **react-body-highlighter 2.0.5** — front and back body outline polygons, split by muscle group.
  Source: https://github.com/GV79/react-body-highlighter. Licence: MIT (copyright 2020 GV79); notice kept in `src/data/bodymap.ts`.
  Only the polygon data is used; colouring and layout are Overload's own.

## Milestones (`src/domain/achievements.ts`)

These are gym conventions, not standards from any governing body. Overload labels them as milestones, never as rankings.

- **Plate milestones** — a 20 kg bar with one, two, three or four 20 kg plates per side (60/100/140/180/220 kg), after the "1/2/3/4 plate club" (135/225/315/405 lb press/bench/squat/deadlift).
  Sources: https://repstack.pages.dev/strength-standards/1-2-3-4-plate-club/ and https://strengthjourneys-git-main-wayneschullers-projects.vercel.app/plate-milestones. The kg figures are the usual metric loading, slightly under the lb originals.
- **Bodyweight ratios** — bench 1×, squat 1.5×, deadlift 2× bodyweight: https://bodybuilding.com/content/8-gym-benchmarks-everyone-can-achieve.html and https://www.artofmanliness.com/health-fitness/fitness/strength-benchmarks-for-men/.
  Overhead press 1× is FitnessVolt's "excellent" tier (https://fitnessvolt.com/strength-standards/); sources disagree on the press. Barbell row 1× is Overload's own choice; no source found.
- **Pull-ups 10 and 20, push-ups 50** — https://fitnessvolt.com/20-pull-ups-and-50-push-ups/ and https://www.active.com/fitness/articles/15-workout-milestones-every-fit-person-should-reach.
- **Plank 1 minute** — same sources. The 2- and 5-minute tiers, 100 push-ups, 10/20 dips and the first pull-up are Overload's own stretch goals; no source found.
- **Counting** — a weighted milestone needs that weight on the bar in one working set, at any reps (no estimated maxes). Warm-ups never count. "Nearly" means within 5% in one workout.
- **Trophies** — percentile from the cited ranking tables above: beat 50% bronze, 70% silver, 90% gold. The squat, bench and deadlift tables compare against competitive powerlifters.

## Built-in exercise list

- Chosen to cover every exercise in StrengthLog's top-25 lists (all users, men, women) by share of sets logged, plus core, bodyweight and cardio staples.
  Source: "The Most Popular Gym Exercises for Men & Women in 2025", StrengthLog, 26 Nov 2025, https://www.strengthlog.com/most-popular-exercises/ (700,000+ users).
