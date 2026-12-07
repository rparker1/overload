import { describe, expect, test } from 'vitest'
import { headline, overall } from './rankings'
import type { RankTable } from '../domain/rank'

const table = { points: [[10, 10], [90, 90]] } as unknown as RankTable

describe('headline', () => {
  test('inside the table shows Top N%', () => expect(headline({ status: 'percentile', percentile: 74.5, clamp: null, table })).toBe('Top 26%'))
  test('above the last point never overstates', () => expect(headline({ status: 'percentile', percentile: 90, clamp: 'above', table })).toBe('Above 90th percentile'))
  test('below the first point', () => expect(headline({ status: 'percentile', percentile: 10, clamp: 'below', table })).toBe('Below 10th percentile'))
  test('above 99 reads naturally', () => expect(headline({ status: 'percentile', percentile: 99, clamp: 'above', table })).toBe('Above 99th percentile'))
})

describe('overall', () => {
  const pct = (percentile: number) => ({ exercise: {} as never, value: 0, result: { status: 'percentile' as const, percentile, clamp: null, table } })
  const band = { exercise: {} as never, value: 0, result: { status: 'band' as const, label: 'Good', index: 2, count: 5, table } }
  test('averages percentile rankings only', () => expect(overall([pct(80), pct(60), band])).toEqual({ topPercent: 30, count: 2 }))
  test('null when nothing has a percentile', () => expect(overall([band])).toBeNull())
})
