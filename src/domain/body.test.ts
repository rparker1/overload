import { expect, test } from 'vitest'
import { bmi, recordMeasure, series, totalToAdded } from './body'
import { profile } from './fixtures'

test('bmi is kg over height in metres squared, to one decimal', () => {
  expect(bmi(80, 180)).toBe(24.7)
})

test('bmi series follows the bodyweight history', () => {
  const p = { ...profile, heightCm: 180, bodyweights: [{ date: '2026-02-01', kg: 82 }, { date: '2026-01-01', kg: 80 }] }
  expect(series(p, 'bmi')).toEqual([{ date: '2026-01-01', value: 24.7 }, { date: '2026-02-01', value: 25.3 }])
})

test('bmi series is empty without a height', () => {
  expect(series(profile, 'bmi')).toEqual([])
})

test('bodyweight series comes from the bodyweights list', () => {
  expect(series(profile, 'bodyweight')).toEqual([{ date: '2026-01-01', value: 80 }])
})

test('a second entry on the same day replaces the first', () => {
  const once = recordMeasure(profile, 'waist', 84, '2026-03-01')
  const twice = recordMeasure(once, 'waist', 83.5, '2026-03-01')
  expect(series(twice, 'waist')).toEqual([{ date: '2026-03-01', value: 83.5 }])
})

test('recording bodyweight writes the bodyweights list', () => {
  const p = recordMeasure(profile, 'bodyweight', 79, '2026-03-01')
  expect(p.bodyweights).toEqual([{ date: '2026-01-01', kg: 80 }, { date: '2026-03-01', kg: 79 }])
})

test('total weight converts to added weight, refusing less than bodyweight', () => {
  expect(totalToAdded(90, 80)).toBe(10)
  expect(totalToAdded(80, 80)).toBe(0)
  expect(totalToAdded(79, 80)).toBeNull()
})
