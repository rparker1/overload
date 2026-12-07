export type Sex = 'male' | 'female'

export interface Profile {
  sex: Sex
  dob: string // YYYY-MM-DD
  bodyweights: { date: string; kg: number }[]
  weeklyTarget: number
  heightCm?: number
  /** Optional measurements chosen at setup; bodyweight is always tracked. */
  track?: TrackKey[]
  measurements?: { date: string; key: MeasureKey; value: number }[]
  lastBackup?: string
}

export type MeasureKey = 'waist' | 'chest' | 'arms' | 'thighs' | 'hips' | 'bodyFat'
export type TrackKey = MeasureKey | 'bmi'

export type ExerciseType = 'weighted' | 'bodyweight-reps' | 'timed'

export interface Exercise {
  id: string
  name: string
  type: ExerciseType
  addBodyweight?: boolean
  repMin: number
  repMax: number
  incrementKg: number
  /** Everkinetic guide id, e.g. '0042' */
  guideId?: string
}

export interface WorkSet {
  id: string
  exerciseId: string
  kg: number // for addBodyweight exercises: the added weight only
  reps: number
  seconds?: number
  done: boolean
  warmup: boolean
}

export interface Workout {
  id: string
  date: string // YYYY-MM-DD
  sets: WorkSet[]
}

export interface AppData {
  version: 1
  profile: Profile | null
  exercises: Exercise[]
  workouts: Workout[]
}
