import { describe, expect, test } from 'vitest'
import { ageOn, ipfClass, rank, type RankTable } from './rank'
import { exercise, profile } from './fixtures'

const src = { citation: 'Test source', year: 2020 }
const benchTable: RankTable = { id: 'b-m-83', exerciseId: 'bench-press', kind: 'percentile', sex: 'male', weightClassKg: 83, population: 'competitive powerlifters', source: src,
  points: [[60, 1], [100, 50], [140, 99]] }
const benchOther: RankTable = { ...benchTable, id: 'b-m-93', weightClassKg: 93, points: [[0, 1], [1, 99]] }
const pushBands: RankTable = { id: 'p-m-30', exerciseId: 'push-up', kind: 'bands', sex: 'male', ageMin: 30, ageMax: 39, population: 'adults', source: src,
  bands: [{ min: 0, label: 'Needs improvement' }, { min: 12, label: 'Fair' }, { min: 17, label: 'Good' }, { min: 22, label: 'Very good' }, { min: 29, label: 'Excellent' }] }
const pushYoung: RankTable = { ...pushBands, id: 'p-m-20', ageMin: 20, ageMax: 29, bands: [{ min: 0, label: 'Wrong table' }] }
const tables = [benchOther, benchTable, pushYoung, pushBands]
const today = '2026-12-07'

describe('helpers', () => {
  test('ageOn counts birthdays', () => { expect(ageOn('1990-12-08', today)).toBe(35); expect(ageOn('1990-12-07', today)).toBe(36) })
  test('ipfClass men', () => { expect(ipfClass('male', 80)).toBe(83); expect(ipfClass('male', 83)).toBe(83); expect(ipfClass('male', 130)).toBe('open') })
  test('ipfClass women', () => { expect(ipfClass('female', 47)).toBe(47); expect(ipfClass('female', 60)).toBe(63); expect(ipfClass('female', 90)).toBe('open') })
})

describe('rank', () => {
  test('interpolates between points', () => {
    const r = rank(tables, exercise('bench-press'), profile, 120, today)
    expect(r).toMatchObject({ status: 'percentile', percentile: 74.5, clamp: null })
    if (r.status === 'percentile') expect(r.table.id).toBe('b-m-83')
  })
  test('rank clamps below the first point', () =>
    expect(rank(tables, exercise('bench-press'), profile, 40, today)).toMatchObject({ status: 'percentile', percentile: 1, clamp: 'below' }))
  test('rank clamps above the last point', () =>
    expect(rank(tables, exercise('bench-press'), profile, 200, today)).toMatchObject({ status: 'percentile', percentile: 99, clamp: 'above' }))
  test('band lookup picks the highest band reached, for the right age', () =>
    expect(rank(tables, exercise('push-up'), profile, 25, today)).toMatchObject({ status: 'band', label: 'Very good', index: 3, count: 5 }))
  test('band exactly on a cut-off counts as reached', () =>
    expect(rank(tables, exercise('push-up'), profile, 29, today)).toMatchObject({ label: 'Excellent' }))
  test('rank returns needs-profile without a profile', () =>
    expect(rank(tables, exercise('bench-press'), null, 100, today)).toEqual({ status: 'needs-profile' }))
  test('rank returns needs-profile when a class table needs a missing bodyweight', () =>
    expect(rank(tables, exercise('bench-press'), { ...profile, bodyweights: [] }, 100, today)).toEqual({ status: 'needs-profile' }))
  test('no-source when nothing matches', () =>
    expect(rank(tables, exercise('plank'), profile, 60, today)).toEqual({ status: 'no-source' }))
  test('no-source for the other sex', () =>
    expect(rank(tables, exercise('bench-press'), { ...profile, sex: 'female' }, 100, today)).toEqual({ status: 'no-source' }))
})
