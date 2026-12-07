import { expect, test } from 'vitest'
import { distUnit, fmtDistance, fmtDuration, fmtPace, fmtWeight, fromKg, fromMetres, inputWeight, parseDuration, toKg, toMetres, unitOf } from './units'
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
test('distance follows the weight unit: km or miles, stored in metres', () => {
  expect(distUnit('kg')).toBe('km')
  expect(distUnit('lb')).toBe('mi')
  expect(fmtDistance(5000, 'kg')).toBe('5.00 km')
  expect(fmtDistance(toMetres(3.1, 'lb'), 'lb')).toBe('3.10 mi')
  expect(fromMetres(1609.344, 'lb')).toBe(1)
})
test('durations and pace', () => {
  expect(fmtDuration(90)).toBe('1:30')
  expect(fmtDuration(3725)).toBe('1:02:05')
  expect(fmtDuration(5)).toBe('0:05')
  expect(fmtPace(1510, 5000, 'kg')).toBe('5:02 /km')
  expect(parseDuration('1:30')).toBe(90)
  expect(parseDuration('90')).toBe(90)
  expect(parseDuration('1:02:05')).toBe(3725)
  expect(parseDuration('abc')).toBeNull()
  expect(parseDuration('1:75')).toBeNull()
})
