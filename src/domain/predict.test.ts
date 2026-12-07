import { describe, expect, test } from 'vitest'
import { dayNumber, fitTrend, project } from './predict'

const curve = (d: number) => 100 + 5 * Math.log(d + 1)
const pts = [0, 7, 14, 21, 28].map((d) => ({ day: 1000 + d, value: curve(d) }))

describe('dayNumber', () => {
  test('epoch is day 0', () => expect(dayNumber('1970-01-01')).toBe(0))
  test('counts days', () => expect(dayNumber('1970-01-11')).toBe(10))
})

describe('fitTrend', () => {
  test('recovers a log curve', () => {
    const t = fitTrend(pts)!
    expect(t.a).toBeCloseTo(100, 6)
    expect(t.b).toBeCloseTo(5, 6)
    expect(t.se).toBeCloseTo(0, 6)
    expect(t.n).toBe(5)
  })
  test('fitTrend returns null for 3 points', () => expect(fitTrend(pts.slice(0, 3))).toBeNull())
  test('fitTrend returns null for 4 points spanning 13 days', () =>
    expect(fitTrend([0, 4, 9, 13].map((d) => ({ day: d, value: curve(d) })))).toBeNull())
  test('fitTrend returns null for 4 points on one day', () =>
    expect(fitTrend([1, 2, 3, 4].map((v) => ({ day: 50, value: v })))).toBeNull())
  test('ignores input order', () => {
    const t = fitTrend([...pts].reverse())!
    expect(t.b).toBeCloseTo(5, 6)
  })
})

describe('project', () => {
  test('projects along the curve with a band', () => {
    const noisy = pts.map((p, i) => ({ ...p, value: p.value + (i % 2 ? 1 : -1) }))
    const t = fitTrend(noisy)!
    const r = project(t, 1000 + 56)
    expect(r.mid).toBeCloseTo(t.a + t.b * Math.log(57), 6)
    expect(r.lo).toBeLessThan(r.mid)
    expect(r.hi).toBeGreaterThan(r.mid)
    expect(Number.isFinite(r.lo) && Number.isFinite(r.hi)).toBe(true)
  })
})
