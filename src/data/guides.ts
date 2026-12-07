import type { Exercise } from '../domain/types'
import { SEED_EXERCISES } from './seed'

export interface Guide {
  id: string
  title: string
  type: 'weighted' | 'bodyweight-reps'
  primary: string[]
  secondary: string[]
  equipment: string[]
  steps: string[]
  images: string[]
}

/** Exercises saved before guides existed have no guideId, so fall back to the seed's link. */
export const guideIdFor = (ex: Exercise) => ex.guideId ?? SEED_EXERCISES.find((s) => s.id === ex.id)?.guideId

/** The guide list is ~200 KB, so it loads on first use rather than with the app. */
export const loadGuides = (): Promise<Guide[]> => import('./guides.json').then((m) => m.default as Guide[])

export const guideImage = (file: string) => `${import.meta.env.BASE_URL}guides/${file}`

export const GUIDE_CREDIT = { citation: 'Everkinetic exercise illustrations and instructions', year: 2022, url: 'https://github.com/everkinetic/data', licence: 'CC BY-SA 4.0' }

/** Drawings for an exercise: its own override first, then its guide's. */
export const imagesFor = (ex: Exercise, guides: Guide[]) => ex.images ?? guides.find((g) => g.id === guideIdFor(ex))?.images ?? []
export const WGER_CREDIT = { citation: 'Everkinetic and wger.de exercise drawings via wger.de (recoloured)', year: 2015, url: 'https://wger.de', licence: 'CC BY-SA 3.0' }

const BY_WGER = new Set(['wger-195.png', 'wger-196.png']) // machine shoulder press: drawn by wger.de, not Everkinetic

/** Licence credit for a guide's drawing and steps; CC BY-SA requires naming who made each. */
export function drawingCredit(images: string[] | undefined) {
  if (!images?.some((f) => f.startsWith('wger-'))) return 'Drawing and steps: Everkinetic, CC BY-SA 4.0'
  return `Drawing: ${images.some((f) => BY_WGER.has(f)) ? 'wger.de' : 'Everkinetic via wger.de'}, CC BY-SA 3.0. Steps: Everkinetic, CC BY-SA 4.0`
}
