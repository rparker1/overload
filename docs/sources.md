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
