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
