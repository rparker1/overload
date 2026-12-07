import { RANK_TABLES } from '../data/rankings'
import { rank, type RankResult } from '../domain/rank'
import type { AppData, Exercise } from '../domain/types'

export interface Ranked { exercise: Exercise; value: number; result: RankResult }

/** Rank each exercise's latest session metric. */
export function rankAll(data: AppData, metrics: Map<string, { value: number }[]>, today: string): Ranked[] {
  return data.exercises.flatMap((exercise) => {
    const pts = metrics.get(exercise.id)
    if (!pts?.length) return []
    const value = pts[pts.length - 1].value
    return [{ exercise, value, result: rank(RANK_TABLES, exercise, data.profile, value, today) }]
  })
}

export const topPercent = (percentile: number) => Math.max(1, Math.round(100 - percentile))

/** The single most flattering ranking, for the Home card. */
export function bestRank(list: Ranked[]): Ranked | null {
  const score = (r: Ranked) =>
    r.result.status === 'percentile' ? r.result.percentile / 100
    : r.result.status === 'band' ? (r.result.index + 0.5) / r.result.count
    : -1
  const sorted = list.filter((r) => score(r) >= 0).sort((a, b) => score(b) - score(a))
  return sorted[0] ?? null
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

/** Headline for a percentile result. Off the ends of a table it says so instead of guessing. */
export function headline(r: Extract<RankResult, { status: 'percentile' }>): string {
  if (r.clamp === 'above') return `Above ${ordinal(Math.round(r.percentile))} percentile`
  if (r.clamp === 'below') return `Below ${ordinal(Math.round(r.percentile))} percentile`
  return `Top ${topPercent(r.percentile)}%`
}

/** Overall rank: mean percentile across lifts with a percentile ranking. Band ratings are never converted. */
export function overall(list: Ranked[]): { topPercent: number; count: number } | null {
  const ps = list.flatMap((r) => (r.result.status === 'percentile' ? [r.result.percentile] : []))
  if (!ps.length) return null
  return { topPercent: topPercent(ps.reduce((a, b) => a + b, 0) / ps.length), count: ps.length }
}
