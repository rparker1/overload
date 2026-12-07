import { SEED_EXERCISES } from '../data/seed'
import type { AppData, Profile, WorkSet, Workout } from './types'

export const exercise = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!
export const profile: Profile = { sex: 'male', dob: '1990-01-01', weeklyTarget: 3, bodyweights: [{ date: '2026-01-01', kg: 80 }] }

let n = 0
export const s = (exerciseId: string, kg: number, reps: number, extra: Partial<WorkSet> = {}): WorkSet =>
  ({ id: `s${n++}`, exerciseId, kg, reps, done: true, warmup: false, ...extra })
export const wo = (date: string, sets: WorkSet[]): Workout => ({ id: `w-${date}-${n++}`, date, sets })
export const app = (workouts: Workout[], p: Profile | null = profile): AppData =>
  ({ version: 1, profile: p, exercises: SEED_EXERCISES, workouts })
