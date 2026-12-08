import { guideIdFor, type Guide } from '../data/guides'
import { dayNumber } from './predict'
import type { AppData, Exercise, Muscle } from './types'

/**
 * A training-load estimate, not a physiological measure: each working set in the last week adds 1 to its primary
 * muscles and 0.5 to secondary ones, and that contribution halves every HALF_LIFE_DAYS.
 */
export const HALF_LIFE_DAYS = 2
export const WINDOW_DAYS = 7
/** Load at which a muscle shows fully red: roughly one hard session's worth of sets for that muscle. */
export const FULL_SETS = 10
export const BASE_COLOUR = '#26262B' // solid, so the card's glow doesn't tint resting muscles

/** Everkinetic muscle names (typos included, as they appear in the data) → body-map regions. */
const REGIONS: Record<string, string[]> = {
  'triceps brachii': ['triceps'], 'biceps brachii': ['biceps'], bicpes: ['biceps'],
  deltoid: ['front-deltoids', 'back-deltoids'], should: ['front-deltoids', 'back-deltoids'], 'deltoideus (clavicula)': ['front-deltoids'],
  'ischiocrural muscles': ['hamstring'], 'pectoralis major': ['chest'], gastrocnemius: ['calves'], soleus: ['left-soleus', 'right-soleus'],
  quadriceps: ['quadriceps'], forearm: ['forearm'], forerm: ['forearm'], 'glutaeus maximus': ['gluteal'], 'latissimus dorsi': ['upper-back'],
  abdominals: ['abs'], 'erector spinae': ['lower-back'], trapezius: ['trapezius'], core: ['abs', 'obliques', 'lower-back'],
  'hip abductors': ['abductors'], 'upper back': ['upper-back'], back: ['upper-back', 'lower-back'], obliques: ['obliques'],
}

/** Seeded lifts Everkinetic has no drawing for. */
const NO_GUIDE: Record<string, { primary: string[]; secondary: string[] }> = {
  'overhead-press': { primary: ['front-deltoids'], secondary: ['triceps', 'trapezius'] },
  plank: { primary: ['abs'], secondary: ['obliques', 'lower-back'] },
}

/** Prime movers the Everkinetic data omits, keyed by guide id so library picks of the same lift get them too. */
const EXTRA_PRIMARY: Record<string, string[]> = { '0122': ['gluteal'], '0099': ['gluteal'] } // barbell squat, barbell deadlift

/** Fallback for exercises with no guide: the body part chosen for them. Cardio and full-body light nothing. */
const MUSCLE_REGIONS: Partial<Record<Muscle, string[]>> = {
  chest: ['chest'], back: ['upper-back'], shoulders: ['front-deltoids', 'back-deltoids'], biceps: ['biceps'], triceps: ['triceps'],
  quads: ['quadriceps'], hamstrings: ['hamstring'], glutes: ['gluteal'], calves: ['calves'], core: ['abs', 'obliques'],
}

export function regionsFor(ex: Exercise, guides: Guide[]) {
  if (NO_GUIDE[ex.id]) return NO_GUIDE[ex.id]
  const g = guides.find((x) => x.id === guideIdFor(ex))
  if (!g) {
    if (guideIdFor(ex)) return null // guides still loading: wait rather than show a partial set
    const own = ex.muscle && MUSCLE_REGIONS[ex.muscle]
    return own ? { primary: own, secondary: [] } : null
  }
  const map = (ms: string[]) => [...new Set(ms.flatMap((m) => REGIONS[m] ?? []))]
  return { primary: [...map(g.primary), ...(EXTRA_PRIMARY[g.id] ?? [])], secondary: map(g.secondary) }
}

export function fatigue(d: AppData, guides: Guide[], today: string): Map<string, number> {
  const out = new Map<string, number>()
  const add = (r: string, v: number) => out.set(r, (out.get(r) ?? 0) + v)
  for (const w of d.workouts) {
    const age = dayNumber(today) - dayNumber(w.date)
    if (age < 0 || age > WINDOW_DAYS) continue
    const decay = 0.5 ** (age / HALF_LIFE_DAYS)
    for (const set of w.sets) {
      if (!set.done || set.warmup) continue
      const ex = d.exercises.find((e) => e.id === set.exerciseId)
      const r = ex && regionsFor(ex, guides)
      if (!r) continue
      r.primary.forEach((m) => add(m, decay))
      r.secondary.filter((m) => !r.primary.includes(m)).forEach((m) => add(m, decay / 2))
    }
  }
  return out
}

const STOPS: [number, [number, number, number]][] = [[0, [58, 58, 64]], [0.45, [255, 159, 67]], [1, [255, 45, 26]]]

/** Grey → amber → red. Square root spreads the low end, so one or two sets still show. */
export function heat(score: number) {
  if (score <= 0) return BASE_COLOUR
  const u = Math.sqrt(Math.min(1, score / FULL_SETS))
  const i = u <= STOPS[1][0] ? 0 : 1
  const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1]
  const k = (u - a) / (b - a)
  return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * k)).join(', ')})`
}

/** Body-map region → plain name. */
export const REGION_NAMES: Record<string, string> = {
  chest: 'Chest', 'front-deltoids': 'Front delts', 'back-deltoids': 'Rear delts', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms',
  abs: 'Abs', obliques: 'Obliques', trapezius: 'Traps', 'upper-back': 'Lats', 'lower-back': 'Lower back', gluteal: 'Glutes',
  quadriceps: 'Quads', hamstring: 'Hamstrings', calves: 'Calves', 'left-soleus': 'Calves', 'right-soleus': 'Calves', adductor: 'Adductors', abductors: 'Abductors',
}
