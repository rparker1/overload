// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildTables, parseCsvLine, quantile } from './build-opl-tables.mjs'

const lines = readFileSync(new URL('./fixtures/opl-sample.csv', import.meta.url), 'utf8').trim().split('\n')
const header = parseCsvLine(lines[0])
const rows = lines.slice(1).map((l) => Object.fromEntries(parseCsvLine(l).map((v, i) => [header[i], v])))

describe('build-opl-tables', () => {
  test('parses quoted fields with commas', () => expect(parseCsvLine('"Smith, A",M,"x, y"')).toEqual(['Smith, A', 'M', 'x, y']))
  test('quantile interpolates', () => { expect(quantile([1, 2, 3, 4, 5], 50)).toBe(3); expect(quantile([10, 20], 50)).toBe(15) })
  const tables = buildTables(rows, '2026-12-07', 1)
  const bench83 = tables.find((t) => t.id === 'opl-bench-press-male-83')
  test('keeps raw, recent, valid entries and each lifter once at their best', () => {
    // Smith best 150, Jones 100, E Fail bench 110 (squat failed only) → 3 lifters
    expect(bench83.points[0][0]).toBeCloseTo(100.2, 6)
    expect(bench83.points.at(-1)[0]).toBeCloseTo(149.2, 6)
    expect(bench83.n).toBe(3)
  })
  test('failed lifts, wraps, old meets and missing bodyweights are excluded', () => {
    const squat83 = tables.find((t) => t.id === 'opl-squat-male-83')
    expect(squat83.n).toBe(1) // only Smith: E Fail failed, D Wraps not raw, C Old too old, H Nobw has no class
  })
  test('classes and sexes are separate tables with sources', () => {
    expect(tables.find((t) => t.id === 'opl-deadlift-male-105').weightClassKg).toBe(105)
    expect(tables.find((t) => t.id === 'opl-bench-press-female-63').sex).toBe('female')
    expect(bench83.source.citation).toMatch(/OpenPowerlifting/)
    expect(bench83.population).toMatch(/raw/i)
  })
  test('tables below the minimum sample are dropped', () =>
    expect(buildTables(rows, '2026-12-07', 2).some((t) => t.id === 'opl-squat-male-83')).toBe(false))
})
