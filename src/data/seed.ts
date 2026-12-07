import type { Exercise } from '../domain/types'
import { CATALOGUE } from './catalogue'

/** What a new install starts with; everything else is picked from the catalogue. */
const SEED_IDS = ['bench-press', 'squat', 'deadlift', 'overhead-press', 'barbell-row', 'pull-up', 'dip', 'push-up', 'plank']
export const SEED_EXERCISES: Exercise[] = SEED_IDS.map((id) => CATALOGUE.find((e) => e.id === id)!)
