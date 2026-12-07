import type { Profile, WeightUnit } from './types'

/** Exact kilograms per pound. Weights are always stored in kg; this only changes what's shown and typed. */
export const LB = 0.45359237

export const unitOf = (p: Profile | null): WeightUnit => p?.unit ?? 'kg'
export const fromKg = (kg: number, u: WeightUnit) => (u === 'lb' ? kg / LB : kg)
export const toKg = (v: number, u: WeightUnit) => (u === 'lb' ? v * LB : v)
export const fmtWeight = (kg: number, u: WeightUnit) => `${Number(fromKg(kg, u).toFixed(1)).toLocaleString('en-GB')} ${u}`
/** Value for a number input: what the user typed, back from kg, without float noise. */
export const inputWeight = (kg: number | null | undefined, u: WeightUnit): number | '' => (kg == null ? '' : Math.round(fromKg(kg, u) * 100) / 100)

const MILE = 1609.344
export const distUnit = (u: WeightUnit) => (u === 'lb' ? 'mi' : 'km')
export const toMetres = (v: number, u: WeightUnit) => v * (u === 'lb' ? MILE : 1000)
export const fromMetres = (m: number, u: WeightUnit) => m / (u === 'lb' ? MILE : 1000)
export const fmtDistance = (m: number, u: WeightUnit) => `${fromMetres(m, u).toFixed(2)} ${distUnit(u)}`
export const fmtDuration = (secs: number) => {
  const t = Math.max(0, Math.round(secs))
  const [h, m, s] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60]
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`
}
export const fmtPace = (seconds: number, metres: number, u: WeightUnit) => `${fmtDuration(seconds / fromMetres(metres, u))} /${distUnit(u)}`
/** '90', '1:30' or '1:02:05' → seconds; null if not a time. */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(':')
  if (parts.length > 3 || parts.some((x) => !/^\d+$/.test(x))) return null
  const n = parts.map(Number)
  if (n.slice(1).some((x) => x > 59)) return null
  return n.reduce((t, x) => t * 60 + x, 0)
}
