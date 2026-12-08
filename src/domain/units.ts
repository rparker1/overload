import type { Profile, WeightUnit } from './types'

/** Exact kilograms per pound. Weights are always stored in kg; this only changes what's shown and typed. */
export const LB = 0.45359237

export const unitOf = (p: Profile | null): WeightUnit => p?.unit ?? 'kg'
export const fromKg = (kg: number, u: WeightUnit) => (u === 'lb' ? kg / LB : kg)
export const toKg = (v: number, u: WeightUnit) => (u === 'lb' ? v * LB : v)
export const fmtWeight = (kg: number, u: WeightUnit) => `${Number(fromKg(kg, u).toFixed(1)).toLocaleString('en-GB')} ${u}`
/** Value for a number input: what the user typed, back from kg, without float noise. */
export const inputWeight = (kg: number | null | undefined, u: WeightUnit): number | '' => (kg == null ? '' : Math.round(fromKg(kg, u) * 100) / 100)
