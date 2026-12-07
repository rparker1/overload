export interface Trend { a: number; b: number; se: number; firstDay: number; lastDay: number; n: number }

const MIN_POINTS = 4
const MIN_SPAN_DAYS = 14

export function dayNumber(date: string): number {
  return Math.round(Date.parse(date + 'T00:00:00Z') / 86_400_000)
}

/** Least-squares fit of value = a + b·ln(day − firstDay + 1). Null when data is too thin. */
export function fitTrend(points: { day: number; value: number }[]): Trend | null {
  const n = points.length
  if (n < MIN_POINTS) return null
  const days = points.map((p) => p.day)
  const firstDay = Math.min(...days)
  const lastDay = Math.max(...days)
  if (lastDay - firstDay < MIN_SPAN_DAYS) return null
  const xs = points.map((p) => Math.log(p.day - firstDay + 1))
  const ys = points.map((p) => p.value)
  const mx = xs.reduce((s, x) => s + x, 0) / n
  const my = ys.reduce((s, y) => s + y, 0) / n
  let sxx = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2
    sxy += (xs[i] - mx) * (ys[i] - my)
  }
  if (sxx === 0) return null
  const b = sxy / sxx
  const a = my - b * mx
  const ssr = xs.reduce((s, x, i) => s + (ys[i] - (a + b * x)) ** 2, 0)
  return { a, b, se: Math.sqrt(ssr / (n - 2)), firstDay, lastDay, n }
}

// shortcut: band is ±2 residual SE and ignores parameter uncertainty; upgrade to a proper prediction interval if bands look too narrow with few points.
export function project(t: Trend, day: number): { mid: number; lo: number; hi: number } {
  const mid = t.a + t.b * Math.log(Math.max(day - t.firstDay, 0) + 1)
  return { mid, lo: mid - 2 * t.se, hi: mid + 2 * t.se }
}
