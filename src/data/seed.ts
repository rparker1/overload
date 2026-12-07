import type { Exercise } from '../domain/types'

const barbell = (id: string, name: string, guideId?: string): Exercise => ({ id, name, type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5, ...(guideId ? { guideId } : {}) })
const loadedBodyweight = (id: string, name: string, guideId: string): Exercise => ({ id, name, type: 'weighted', addBodyweight: true, repMin: 5, repMax: 12, incrementKg: 2.5, guideId })

export const SEED_EXERCISES: Exercise[] = [
  barbell('bench-press', 'Bench press', '0042'),
  barbell('squat', 'Squat', '0122'),
  barbell('deadlift', 'Deadlift', '0099'),
  barbell('overhead-press', 'Overhead press'), // Everkinetic has seated presses only
  barbell('barbell-row', 'Barbell row', '0298'),
  loadedBodyweight('pull-up', 'Pull-up', '0087'),
  loadedBodyweight('dip', 'Dip', '0054'),
  { id: 'push-up', name: 'Push-up', type: 'bodyweight-reps', repMin: 0, repMax: 0, incrementKg: 0, guideId: '0077' },
  { id: 'plank', name: 'Plank', type: 'timed', repMin: 0, repMax: 0, incrementKg: 0 },
]
