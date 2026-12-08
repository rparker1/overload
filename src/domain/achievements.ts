import { rank, type RankTable } from './rank'
import { bodyweightOn, sessionMetric, workingSets } from './strength'
import type { AppData, Exercise, WeightUnit, Workout } from './types'
import { LB, fmtWeight, unitOf } from './units'
import { computeXp, isoWeekStart, levelFor, volume } from './xp'

export type Trophy = 'bronze' | 'silver' | 'gold'

/** Trophy for a percentile (share of people beaten): top 50% bronze, top 30% silver, top 10% gold. */
export function trophyFor(percentile: number): Trophy | null {
  return percentile >= 90 ? 'gold' : percentile >= 70 ? 'silver' : percentile >= 50 ? 'bronze' : null
}

/** kg: weight on the bar in one set (any reps). bw: that weight as a multiple of bodyweight. reps/seconds: one set. */
type Kind = 'kg' | 'bw' | 'reps' | 'seconds'
interface Def { kind: Kind; target: number; label: string }

// Gym conventions, not official standards (see docs/sources.md): n plates per side on a 20 kg bar with 20 kg
// plates, or for pound users a 45 lb bar with 45 lb plates (135/225/315/405 lb).
const plates = (...counts: number[]): Def[] => counts.map((n) => ({ kind: 'kg', target: n, label: `${n} plate${n === 1 ? '' : 's'}` }))
const plateKg = (n: number, u: WeightUnit) => (u === 'lb' ? (45 + 90 * n) * LB : 20 + 40 * n)
const bw = (r: number, label: string): Def => ({ kind: 'bw', target: r, label })
const reps = (...ns: number[]): Def[] => ns.map((t) => ({ kind: 'reps', target: t, label: t === 1 ? 'First rep' : `${t} reps in one set` }))
const secs = (...ns: number[]): Def[] => ns.map((t) => ({ kind: 'seconds', target: t, label: `${t / 60} minute${t === 60 ? '' : 's'}` }))

const CATALOGUE: Record<string, Def[]> = {
  'bench-press': [...plates(1, 2, 3), bw(1, 'Bodyweight bench')],
  squat: [...plates(1, 2, 3, 4), bw(1.5, '1.5 × bodyweight squat')],
  deadlift: [...plates(2, 3, 4, 5), bw(2, 'Double-bodyweight deadlift')],
  'overhead-press': [...plates(1), bw(1, 'Bodyweight overhead press')],
  'barbell-row': [...plates(1, 2, 3), bw(1, 'Bodyweight row')],
  'pull-up': reps(1, 10, 20),
  dip: reps(10, 20),
  'push-up': reps(50, 100),
  plank: secs(60, 120, 300),
}

export interface Milestone {
  id: string
  exercise: Exercise
  label: string
  kind: Kind
  target: number
  /** Best value so far in the milestone's own unit. */
  best: number
  reached: boolean
}

const bestValue = (d: AppData, ex: Exercise, kind: Kind, workouts: Workout[]) =>
  Math.max(0, ...workouts.flatMap((w) => workingSets(w, ex.id).map((x) => {
    if (kind === 'reps') return x.reps
    if (kind === 'seconds') return x.seconds ?? 0
    if (kind === 'kg') return x.kg
    const b = bodyweightOn(d.profile, w.date)
    return b ? x.kg / b : 0
  })))

// Ids name the kg-plate load so they don't change with the display unit.
const idOf = (ex: Exercise, def: Def) => `${ex.id}-${def.kind === 'bw' ? `${def.target}xbw` : def.kind === 'kg' ? plateKg(def.target, 'kg') : def.target}`

/** The exercise's milestones measured over `workouts`. */
export function milestonesFor(d: AppData, ex: Exercise, workouts: Workout[]): Milestone[] {
  const u = unitOf(d.profile)
  return (CATALOGUE[ex.id] ?? []).map((def) => {
    const best = bestValue(d, ex, def.kind, workouts)
    const target = def.kind === 'kg' ? plateKg(def.target, u) : def.target
    const label = def.kind === 'kg' ? `${fmtWeight(target, u)} · ${def.label}` : def.label
    return { id: idOf(ex, def), exercise: ex, label, kind: def.kind, target, best, reached: best >= target - 1e-9 }
  })
}

export interface Achievement {
  id: string
  group: string
  title: string
  /** How to unlock it, shown while locked. */
  how: string
  earned: boolean
  progress: number
}

const trained = (w: Workout) => w.sets.some((x) => x.done && !x.warmup)
const prog = (n: number, of: number) => Math.min(1, of > 0 ? n / of : 0)

/** Every achievement, earned or locked. Milestones appear only for exercises with a logged working set. */
export function achievements(d: AppData, today: string, tables: RankTable[]): Achievement[] {
  const ws = d.workouts.filter((w) => w.date <= today && trained(w))
  const out: Achievement[] = []
  const add = (id: string, group: string, title: string, how: string, n: number, of: number) =>
    out.push({ id, group, title, how, earned: n >= of, progress: prog(n, of) })

  for (const k of [1, 10, 25, 50, 100]) add(`workouts-${k}`, 'Consistency', k === 1 ? 'First workout' : `${k} workouts`, `Finish ${k === 1 ? 'a workout' : `${k} workouts`}`, ws.length, k)

  const target = d.profile?.weeklyTarget ?? 3
  const weeks = new Map<string, number>()
  for (const w of ws) weeks.set(isoWeekStart(w.date), (weeks.get(isoWeekStart(w.date)) ?? 0) + 1)
  const hit = [...weeks].filter(([, n]) => n >= target).map(([wk]) => wk).sort()
  let run = 0, longest = 0
  hit.forEach((wk, i) => {
    run = i > 0 && Date.parse(wk) - Date.parse(hit[i - 1]) === 7 * 864e5 ? run + 1 : 1
    longest = Math.max(longest, run)
  })
  add('week-target', 'Consistency', 'On target', `Train ${target} times in one week`, hit.length, 1)
  add('weeks-4', 'Consistency', 'Four-week run', `Hit your weekly target 4 weeks in a row`, longest, 4)

  const xp = computeXp(d, today)
  const prs = xp.events.filter((e) => e.kind === 'pr').length
  add('prs-1', 'Records', 'First personal best', 'Beat your best on any exercise', prs, 1)
  add('prs-10', 'Records', '10 personal bests', 'Set 10 personal bests', prs, 10)

  const level = levelFor(xp.total).level
  for (const k of [5, 10, 20]) add(`level-${k}`, 'Levels', `Level ${k}`, `Reach level ${k}`, level, k)

  const moved = volume(d, ws)
  for (const t of [10, 100, 1000]) add(`volume-${t}`, 'Volume', `${t.toLocaleString('en-GB')} tonnes`, `Lift ${t.toLocaleString('en-GB')} tonnes in total`, moved / 1000, t)

  let best = 0
  for (const ex of d.exercises) {
    const values = ws.map((w) => sessionMetric(w, ex, d.profile)).filter((v): v is number => v != null)
    if (!values.length) continue
    const r = rank(tables, ex, d.profile, Math.max(...values), today)
    if (r.status === 'percentile') best = Math.max(best, r.percentile)
  }
  for (const [t, p, name] of [['bronze', 50, 'Bronze'], ['silver', 70, 'Silver'], ['gold', 90, 'Gold']] as const)
    add(`trophy-${t}`, 'Rank', `${name} trophy`, `Rank in the top ${100 - p}% on any lift`, best, p)

  for (const ex of d.exercises) {
    const logged = ws.some((w) => workingSets(w, ex.id).length > 0)
    add(`first-set:${ex.id}`, 'Exercises', ex.name, `Log a set of ${ex.name.toLowerCase()}`, logged ? 1 : 0, 1)
    if (!logged) continue
    for (const m of milestonesFor(d, ex, ws))
      out.push({ id: `milestone:${m.id}`, group: ex.name, title: m.label, how: `${ex.name}: ${m.label}`, earned: m.reached, progress: prog(m.best, m.target) })
  }
  return out
}

export interface Review {
  prs: { exercise: Exercise; before: number; after: number }[]
  broken: Milestone[]
  /** Not yet reached, but this workout got within 5%. */
  nearly: Milestone[]
  sets: number
}

/** What the workout on `date` achieved, measured against every earlier day. */
export function workoutReview(d: AppData, date: string): Review {
  const today = d.workouts.filter((w) => w.date === date)
  const earlier = d.workouts.filter((w) => w.date < date)
  const review: Review = { prs: [], broken: [], nearly: [], sets: 0 }
  for (const ex of d.exercises) {
    const sets = today.flatMap((w) => workingSets(w, ex.id))
    if (!sets.length) continue
    review.sets += sets.length
    const after = Math.max(-Infinity, ...today.map((w) => sessionMetric(w, ex, d.profile) ?? -Infinity))
    const before = Math.max(-Infinity, ...earlier.map((w) => sessionMetric(w, ex, d.profile) ?? -Infinity))
    if (Number.isFinite(before) && after > before) review.prs.push({ exercise: ex, before, after })
    const was = milestonesFor(d, ex, earlier)
    milestonesFor(d, ex, today).forEach((m, i) => {
      if (m.reached && !was[i].reached) review.broken.push(m)
      else if (!was[i].reached && !m.reached && m.best >= 0.95 * m.target) review.nearly.push(m)
    })
  }
  return review
}
