import type { Exercise } from '../domain/types'

const barbell = (id: string, name: string): Exercise => ({ id, name, type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5 })
const loadedBodyweight = (id: string, name: string): Exercise => ({ id, name, type: 'weighted', addBodyweight: true, repMin: 5, repMax: 12, incrementKg: 2.5 })

export const SEED_EXERCISES: Exercise[] = [
  barbell('bench-press', 'Bench press'),
  barbell('squat', 'Squat'),
  barbell('deadlift', 'Deadlift'),
  barbell('overhead-press', 'Overhead press'),
  barbell('barbell-row', 'Barbell row'),
  loadedBodyweight('pull-up', 'Pull-up'),
  loadedBodyweight('dip', 'Dip'),
  { id: 'push-up', name: 'Push-up', type: 'bodyweight-reps', repMin: 0, repMax: 0, incrementKg: 0 },
  { id: 'plank', name: 'Plank', type: 'timed', repMin: 0, repMax: 0, incrementKg: 0 },
]
