import { bodyweightOn, sessionMetric, setLoad, workingSets } from './strength'
import type { AppData, Workout } from './types'

export type XpKind = 'set' | 'pr' | 'workout' | 'streak' | 'challenge'
export interface XpEvent { kind: XpKind; xp: number; date: string; label: string }
export interface Challenge { id: string; label: string; xp: number; progress: number; done: boolean }

export const XP = { set: 10, pr: 50, workout: 25, streak: 100, volume: 75, sessions: 100 } as const

export function isoWeekStart(date: string): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const threshold = (level: number) => Math.round(100 * (level - 1) ** 1.5)

export function levelFor(total: number): { level: number; into: number; needed: number } {
  let level = 1
  while (threshold(level + 1) <= total) level++
  return { level, into: total - threshold(level), needed: threshold(level + 1) - threshold(level) }
}

const trained = (w: Workout) => w.sets.some((x) => x.done && !x.warmup)
const sorted = (d: AppData) => [...d.workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
const inWeek = (d: AppData, weekStart: string) => d.workouts.filter((w) => isoWeekStart(w.date) === weekStart && trained(w))

/** Total kg moved in weighted working sets. */
export function volume(d: AppData, workouts: Workout[]): number {
  let total = 0
  for (const w of workouts) {
    const bw = bodyweightOn(d.profile, w.date)
    for (const ex of d.exercises.filter((e) => e.type === 'weighted'))
      for (const x of workingSets(w, ex.id)) total += (setLoad(x, ex, bw) ?? 0) * x.reps
  }
  return total
}

export function weeklyChallenges(d: AppData, weekStart: string): Challenge[] {
  const out: Challenge[] = []
  const prev = volume(d, inWeek(d, addDays(weekStart, -7)))
  if (prev > 0) {
    const now = volume(d, inWeek(d, weekStart))
    out.push({ id: 'volume', label: "Beat last week's volume", xp: XP.volume, progress: Math.min(1, now / prev), done: now > prev })
  }
  const target = d.profile?.weeklyTarget ?? 3
  const count = inWeek(d, weekStart).length
  out.push({ id: 'sessions', label: `Train ${target} times`, xp: XP.sessions, progress: Math.min(1, count / target), done: count >= target })
  return out
}

/** Every XP event, derived from scratch so edits and deletions can never leave it stale. */
export function computeXp(d: AppData, today: string): { total: number; events: XpEvent[] } {
  const events: XpEvent[] = []
  const best = new Map<string, number>()
  const weeks = new Map<string, Workout[]>()

  for (const w of sorted(d).filter((w) => w.date <= today && trained(w))) {
    events.push({ kind: 'workout', xp: XP.workout, date: w.date, label: 'Workout' })
    for (const ex of d.exercises) {
      const sets = workingSets(w, ex.id)
      if (!sets.length) continue
      sets.forEach(() => events.push({ kind: 'set', xp: XP.set, date: w.date, label: ex.name }))
      const m = sessionMetric(w, ex, d.profile)
      if (m == null) continue
      const prior = best.get(ex.id)
      if (prior != null && m > prior) events.push({ kind: 'pr', xp: XP.pr, date: w.date, label: `${ex.name} record` })
      if (prior == null || m > prior) best.set(ex.id, m)
    }
    const wk = isoWeekStart(w.date)
    weeks.set(wk, [...(weeks.get(wk) ?? []), w])
  }

  for (const [wk, ws] of weeks) {
    if (ws.length >= 2) events.push({ kind: 'streak', xp: XP.streak, date: ws[1].date, label: 'Two workouts this week' })
    for (const c of weeklyChallenges(d, wk).filter((c) => c.done))
      events.push({ kind: 'challenge', xp: c.xp, date: ws[ws.length - 1].date, label: c.label })
  }
  return { total: events.reduce((t, e) => t + e.xp, 0), events }
}
