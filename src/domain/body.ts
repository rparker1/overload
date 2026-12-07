import type { MeasureKey, Profile, TrackKey } from './types'

export type BodyKey = TrackKey | 'bodyweight'

export const MEASURES: { key: TrackKey; label: string; unit: string; min: number; max: number }[] = [
  { key: 'waist', label: 'Waist', unit: 'cm', min: 10, max: 300 },
  { key: 'chest', label: 'Chest', unit: 'cm', min: 10, max: 300 },
  { key: 'arms', label: 'Arms', unit: 'cm', min: 10, max: 300 },
  { key: 'thighs', label: 'Thighs', unit: 'cm', min: 10, max: 300 },
  { key: 'hips', label: 'Hips', unit: 'cm', min: 10, max: 300 },
  { key: 'bodyFat', label: 'Body fat', unit: '%', min: 2, max: 70 },
  { key: 'bmi', label: 'BMI', unit: '', min: 0, max: 0 },
]
export const BODYWEIGHT = { key: 'bodyweight' as const, label: 'Bodyweight', unit: 'kg', min: 25, max: 350 }
export const HEIGHT_RANGE = { min: 100, max: 250 }
export const measureInfo = (key: BodyKey) => (key === 'bodyweight' ? BODYWEIGHT : MEASURES.find((m) => m.key === key)!)

export function bmi(kg: number, cm: number): number {
  return Math.round((kg / (cm / 100) ** 2) * 10) / 10
}

/** Dated values for one measurement, oldest first. BMI is derived from bodyweight and height. */
export function series(p: Profile, key: BodyKey): { date: string; value: number }[] {
  const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)
  if (key === 'bodyweight' || key === 'bmi') {
    if (key === 'bmi' && !p.heightCm) return []
    return [...p.bodyweights].sort(byDate).map((b) => ({ date: b.date, value: key === 'bmi' ? bmi(b.kg, p.heightCm!) : b.kg }))
  }
  return (p.measurements ?? []).filter((m) => m.key === key).sort(byDate).map(({ date, value }) => ({ date, value }))
}

/** Profile with `value` recorded for `date`, replacing any entry for that measurement on that day. */
export function recordMeasure(p: Profile, key: MeasureKey | 'bodyweight', value: number, date: string): Profile {
  if (key === 'bodyweight') return { ...p, bodyweights: [...p.bodyweights.filter((b) => b.date !== date), { date, kg: value }] }
  return { ...p, measurements: [...(p.measurements ?? []).filter((m) => !(m.key === key && m.date === date)), { date, key, value }] }
}

/** Profile without the entry for `key` on `date`. */
export function removeMeasure(p: Profile, key: MeasureKey | 'bodyweight', date: string): Profile {
  if (key === 'bodyweight') return { ...p, bodyweights: p.bodyweights.filter((b) => b.date !== date) }
  return { ...p, measurements: (p.measurements ?? []).filter((m) => !(m.key === key && m.date === date)) }
}

/** Added weight for a bodyweight exercise from the total typed in; null when below bodyweight. */
export function totalToAdded(total: number, bodyweight: number): number | null {
  const added = Math.round((total - bodyweight) * 100) / 100
  return added >= 0 ? added : null
}
