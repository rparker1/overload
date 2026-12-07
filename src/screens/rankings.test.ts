import { describe, expect, test } from 'vitest'
import { headline } from './rankings'
import type { RankTable } from '../domain/rank'

const table = { points: [[10, 10], [90, 90]] } as unknown as RankTable

describe('headline', () => {
  test('inside the table shows Top N%', () => expect(headline({ status: 'percentile', percentile: 74.5, clamp: null, table })).toBe('Top 26%'))
  test('above the last point never overstates', () => expect(headline({ status: 'percentile', percentile: 90, clamp: 'above', table })).toBe('Above 90th percentile'))
  test('below the first point', () => expect(headline({ status: 'percentile', percentile: 10, clamp: 'below', table })).toBe('Below 10th percentile'))
  test('above 99 reads naturally', () => expect(headline({ status: 'percentile', percentile: 99, clamp: 'above', table })).toBe('Above 99th percentile'))
})
