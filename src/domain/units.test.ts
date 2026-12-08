import { expect, test } from 'vitest'
import { fmtWeight, fromKg, inputWeight, toKg, unitOf } from './units'
import { profile } from './fixtures'

test('kg is the default unit', () => {
  expect(unitOf(null)).toBe('kg')
  expect(unitOf(profile)).toBe('kg')
  expect(unitOf({ ...profile, unit: 'lb' })).toBe('lb')
})
test('converts with the exact pound', () => {
  expect(toKg(225, 'lb')).toBeCloseTo(102.0583, 4)
  expect(fromKg(toKg(225, 'lb'), 'lb')).toBeCloseTo(225, 9)
  expect(toKg(100, 'kg')).toBe(100)
})
test('formats in the chosen unit', () => {
  expect(fmtWeight(100, 'kg')).toBe('100 kg')
  expect(fmtWeight(toKg(225, 'lb'), 'lb')).toBe('225 lb')
  expect(fmtWeight(2.5, 'lb')).toBe('5.5 lb')
})
test('input values round-trip what was typed', () => {
  expect(inputWeight(toKg(132.5, 'lb'), 'lb')).toBe(132.5)
  expect(inputWeight(null, 'lb')).toBe('')
})
