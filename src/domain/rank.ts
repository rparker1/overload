import { bodyweightOn } from './strength'
import type { Exercise, Profile, Sex } from './types'

export interface RankTable {
  id: string
  exerciseId: string
  kind: 'percentile' | 'bands'
  sex: Sex
  ageMin?: number
  ageMax?: number
  weightClassKg?: number | 'open'
  population: string
  tag?: string // short label shown on screen
  source: { citation: string; year: number; url?: string }
  points?: [value: number, percentile: number][]
  bands?: { min: number; label: string }[]
}

export type RankResult =
  | { status: 'needs-profile' }
  | { status: 'no-source' }
  | { status: 'percentile'; percentile: number; clamp: 'above' | 'below' | null; table: RankTable }
  | { status: 'band'; label: string; index: number; count: number; table: RankTable }

const IPF = { male: [59, 66, 74, 83, 93, 105, 120], female: [47, 52, 57, 63, 69, 76, 84] }

export function ipfClass(sex: Sex, bodyweightKg: number): number | 'open' {
  return IPF[sex].find((limit) => bodyweightKg <= limit) ?? 'open'
}

export function ageOn(dob: string, date: string): number {
  const [y, m, d] = dob.split('-').map(Number)
  const [ty, tm, td] = date.split('-').map(Number)
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
}

function percentileAt(points: [number, number][], value: number) {
  const pts = [...points].sort((a, b) => a[0] - b[0])
  if (value < pts[0][0]) return { percentile: pts[0][1], clamp: 'below' as const }
  if (value > pts[pts.length - 1][0]) return { percentile: pts[pts.length - 1][1], clamp: 'above' as const }
  for (let i = 1; i < pts.length; i++) {
    const [x0, p0] = pts[i - 1]
    const [x1, p1] = pts[i]
    if (value <= x1) return { percentile: x1 === x0 ? p1 : p0 + ((value - x0) / (x1 - x0)) * (p1 - p0), clamp: null }
  }
  return { percentile: pts[pts.length - 1][1], clamp: null }
}

/** Place `value` against the matching cited table. Never extrapolates beyond a table's ends. */
export function rank(tables: RankTable[], ex: Exercise, profile: Profile | null, value: number, today: string): RankResult {
  if (!profile) return { status: 'needs-profile' }
  const candidates = tables.filter((t) => t.exerciseId === ex.id && t.sex === profile.sex)
  if (!candidates.length) return { status: 'no-source' }
  const age = ageOn(profile.dob, today)
  const bw = bodyweightOn(profile, today)
  if (bw == null && candidates.some((t) => t.weightClassKg !== undefined)) return { status: 'needs-profile' }
  const cls = bw == null ? null : ipfClass(profile.sex, bw)
  const table = candidates.find((t) =>
    (t.ageMin === undefined || age >= t.ageMin) && (t.ageMax === undefined || age <= t.ageMax)
    && (t.weightClassKg === undefined || t.weightClassKg === cls))
  if (!table) return { status: 'no-source' }

  if (table.kind === 'bands' && table.bands?.length) {
    const bands = [...table.bands].sort((a, b) => a.min - b.min)
    const index = Math.max(0, bands.reduce((i, b, k) => (value >= b.min ? k : i), -1))
    return { status: 'band', label: bands[index].label, index, count: bands.length, table }
  }
  if (table.kind === 'percentile' && table.points?.length) return { status: 'percentile', ...percentileAt(table.points, value), table }
  return { status: 'no-source' }
}
