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
  /** The user's equipment list: built-in keys and names they added. Unset = DEFAULT_EQUIPMENT. */
  equipment?: Equipment[]
}

export type MeasureKey = 'waist' | 'chest' | 'arms' | 'thighs' | 'hips' | 'bodyFat'
export type TrackKey = MeasureKey | 'bmi'

export type ExerciseType = 'weighted' | 'bodyweight-reps' | 'timed' | 'distance'
export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'core' | 'full-body' | 'cardio'
export type BuiltInEquipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell' | 'band' | 'cardio-machine' | 'none'
/** A built-in kind, or the name of one the user added (e.g. 'Smith machine'). */
export type Equipment = BuiltInEquipment | (string & {})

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
  /** Rest after a working set, in seconds; unset = by kind of exercise */
  restSeconds?: number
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
  /** Set on Finish (ms since epoch); unset on workouts logged before times were kept. Two sessions in a day: first start, last finish. */
  startedAt?: number
  finishedAt?: number
  /** Time spent working out, pauses left out; summed over the day's sessions. */
  activeMs?: number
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
/** What a set was suggested at, so untouched sets can follow how the last one went. */
export interface Aim { kg: number | null; reps: number | null; note: string }
export interface SessionSet { id: string; kg: number | null; reps: number | null; metres?: number | null; warmup: boolean; done: boolean; aim?: Aim }
/** A workout in progress. Open while `runningSince` is set; paused when it is null. */
export interface Session {
  date: string
  name: string
  startedAt: number
  elapsedMs: number
  runningSince: number | null
  items: { exerciseId: string; sets: SessionSet[] }[]
  /** The routine it was started from, if any: finishing offers to update it, or to save a new one. */
  routineId?: string
  /** The set timer, if one is running. Same clock shape as the session's: banked ms plus a running stretch. */
  timer?: SetTimer
  /** Rest countdown after a ticked set; same clock shape. */
  rest?: Rest
}
/** `target` in seconds: counts down to it; null counts up. The first READY_MS are a get-ready and don't count. */
export interface Rest { setId: string; target: number; elapsedMs: number; runningSince: number | null }
export interface SetTimer { setId: string; target: number | null; elapsedMs: number; runningSince: number | null }

/** A progress photo's details; the image itself is kept apart, on the phone and in the account's private bucket. */
export interface Photo { id: string; date: string; w: number; h: number }

/** Kinds of record that sync to the account; plans use their date as id, the profile 'me'. */
export type Kind = 'exercise' | 'workout' | 'routine' | 'plan' | 'profile' | 'photo'
/** A local edit waiting to go up; deleted edits carry null data. */
export interface Change { kind: Kind; id: string; updatedAt: number; deleted: boolean; data: unknown | null }
/** A record as it comes down from the account. */
export interface RemoteRow extends Change { syncedAt: string }
