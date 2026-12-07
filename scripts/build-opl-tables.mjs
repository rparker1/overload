#!/usr/bin/env node
// Builds percentile tables from the OpenPowerlifting CSV bundle.
// Usage: node scripts/build-opl-tables.mjs <openpowerlifting.csv> [minSample]
// Writes src/data/rankings/opl.json. The raw CSV never enters the repo.
import { createReadStream, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const LIFTS = [
  { col: 'Best3SquatKg', event: 'S', exerciseId: 'squat' },
  { col: 'Best3BenchKg', event: 'B', exerciseId: 'bench-press' },
  { col: 'Best3DeadliftKg', event: 'D', exerciseId: 'deadlift' },
]
const IPF = { male: [59, 66, 74, 83, 93, 105, 120], female: [47, 52, 57, 63, 69, 76, 84] }
const PERCENTILES = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99]

export function parseCsvLine(line) {
  const out = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out
}

/** Linear-interpolated quantile of an ascending array, p in 0–100. */
export function quantile(sorted, p) {
  const pos = ((sorted.length - 1) * p) / 100
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

const ipfClass = (sex, bw) => IPF[sex].find((l) => bw <= l) ?? 'open'

function minusYears(date, years) {
  const [y, m, d] = date.split('-')
  return `${Number(y) - years}-${m}-${d}`
}

/** rows: objects keyed by CSV header. Returns RankTable[] (see src/domain/rank.ts). */
export function buildTables(rows, buildDate, minSample = 100) {
  const from = minusYears(buildDate, 5)
  const best = new Map() // `${lift}|${sex}|${name}` → { value, cls }
  for (const r of rows) {
    if (r.Equipment !== 'Raw' || !(r.Date >= from && r.Date <= buildDate)) continue
    const sex = r.Sex === 'M' ? 'male' : r.Sex === 'F' ? 'female' : null
    const bw = Number(r.BodyweightKg)
    if (!sex || !(bw > 0)) continue
    for (const lift of LIFTS) {
      const v = Number(r[lift.col])
      if (!(r.Event ?? '').includes(lift.event) || !(v > 0)) continue
      const key = `${lift.exerciseId}|${sex}|${r.Name}`
      const prev = best.get(key)
      if (!prev || v > prev.value) best.set(key, { value: v, cls: ipfClass(sex, bw) })
    }
  }
  const groups = new Map()
  for (const [key, { value, cls }] of best) {
    const [exerciseId, sex] = key.split('|')
    const g = `${exerciseId}|${sex}|${cls}`
    groups.set(g, [...(groups.get(g) ?? []), value])
  }
  const year = Number(buildDate.slice(0, 4))
  const tables = []
  for (const [g, values] of groups) {
    if (values.length < minSample) continue
    const [exerciseId, sex, clsRaw] = g.split('|')
    const cls = clsRaw === 'open' ? 'open' : Number(clsRaw)
    const sorted = values.sort((a, b) => a - b)
    tables.push({
      id: `opl-${exerciseId}-${sex}-${cls}`,
      exerciseId, kind: 'percentile', sex, weightClassKg: cls, n: sorted.length,
      population: `Competitive powerlifters, raw (no supportive gear), ${sex === 'male' ? 'men' : 'women'}, ${cls === 'open' ? `over ${IPF[sex].at(-1)}` : `up to ${cls}`} kg class, meets ${from} to ${buildDate}, best result per lifter`,
      source: { citation: 'OpenPowerlifting data (openpowerlifting.org)', year, url: 'https://www.openpowerlifting.org/data' },
      points: PERCENTILES.map((p) => [quantile(sorted, p), p]),
    })
  }
  return tables.sort((a, b) => a.id.localeCompare(b.id))
}

async function main(csvPath, minSample) {
  const rl = createInterface({ input: createReadStream(csvPath), crlfDelay: Infinity })
  let header = null
  const rows = []
  const buildDate = new Date().toISOString().slice(0, 10)
  const from = minusYears(buildDate, 5)
  for await (const line of rl) {
    if (!header) { header = parseCsvLine(line); continue }
    const v = parseCsvLine(line)
    // keep memory down: only rows buildTables could use
    if (v[header.indexOf('Equipment')] !== 'Raw' || !(v[header.indexOf('Date')] >= from) || !(Number(v[header.indexOf('BodyweightKg')]) > 0)) continue
    rows.push(Object.fromEntries(['Name', 'Sex', 'Event', 'Equipment', 'BodyweightKg', 'Best3SquatKg', 'Best3BenchKg', 'Best3DeadliftKg', 'Date'].map((k) => [k, v[header.indexOf(k)]])))
  }
  const tables = buildTables(rows, buildDate, minSample)
  const out = new URL('../src/data/rankings/opl.json', import.meta.url)
  writeFileSync(out, JSON.stringify(tables.map((t) => ({ ...t, points: t.points.map(([v, p]) => [Math.round(v * 10) / 10, p]) }))) + '\n')
  console.log(`wrote ${tables.length} tables from ${rows.length} raw entries → ${fileURLToPath(out)}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2], Number(process.argv[3] ?? 100))
