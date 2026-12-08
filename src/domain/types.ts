export type Sex = 'male' | 'female'
export type WeightUnit = 'kg' | 'lb'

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
  /** Display unit for weights; kg when unset. */
  unit?: WeightUnit
}

export type MeasureKey = 'waist' | 'chest' | 'arms' | 'thighs' | 'hips' | 'bodyFat'
export type TrackKey = MeasureKey | 'bmi'

export type ExerciseType = 'weighted' | 'bodyweight-reps' | 'timed' | 'distance'
export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'core' | 'full-body' | 'cardio'
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell' | 'band' | 'cardio-machine' | 'none'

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
  muscle?: Muscle
  equipment?: Equipment
  /** Icon shown when there is no drawing */
  icon?: string
  /** Drawings in public/guides/ used instead of the guide's (start pose first) */
  images?: string[]
}

export interface WorkSet {
  id: string
  exerciseId: string
  kg: number // for addBodyweight exercises: the added weight only
  reps: number
  seconds?: number
  /** distance exercises: time is in `seconds` */
  metres?: number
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
  routines?: Routine[]
  plans?: Plan[]
}

/** One exercise in a routine or plan. `kg` is what the user sees (total weight for pull-ups and dips); `reps` is seconds for timed exercises. */
export interface PlanItem { exerciseId: string; sets: number; kg?: number; reps?: number; metres?: number }
/** `repeat`: ISO weekdays, 1 = Monday. */
export interface Routine { id: string; name: string; items: PlanItem[]; repeat: number[] }
/** One-off plan for a date; beats a repeating routine. Empty `items` = rest day. */
export interface Plan { date: string; name: string; items: PlanItem[]; routineId?: string }

/** `kg` as shown (total for bodyweight lifts); `reps` holds seconds for timed and distance exercises. */
export interface SessionSet { id: string; kg: number | null; reps: number | null; metres?: number | null; warmup: boolean; done: boolean }
/** A workout in progress. Open while `runningSince` is set; paused when it is null. */
export interface Session {
  date: string
  name: string
  startedAt: number
  elapsedMs: number
  runningSince: number | null
  items: { exerciseId: string; sets: SessionSet[] }[]
  /** The set timer, if one is running. Same clock shape as the session's: banked ms plus a running stretch. */
  timer?: SetTimer
}
/** `target` in seconds: counts down to it; null counts up. The first READY_MS are a get-ready and don't count. */
export interface SetTimer { setId: string; target: number | null; elapsedMs: number; runningSince: number | null }
