import { HEIGHT_RANGE, MEASURES } from '../domain/body'
import type { AppData, Exercise, Profile, WorkSet, Workout } from '../domain/types'

export class ImportError extends Error {}

export function exportJson(d: AppData): string {
  return JSON.stringify(d, null, 2)
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const isNum = (v: unknown, min = 0): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function checkProfile(p: unknown): Profile | null {
  if (p === null) return null
  if (!isObj(p) || (p.sex !== 'male' && p.sex !== 'female') || !isDate(p.dob) || !isNum(p.weeklyTarget, 1) || !Array.isArray(p.bodyweights))
    throw new ImportError('The profile in this backup is damaged.')
  if (!p.bodyweights.every((b) => isObj(b) && isDate(b.date) && isNum(b.kg, 1)))
    throw new ImportError('A bodyweight entry in this backup is damaged.')
  if (p.lastBackup !== undefined && !isDate(p.lastBackup)) throw new ImportError('The profile in this backup is damaged.')
  const keys = MEASURES.map((m) => m.key as string)
  if ((p.heightCm !== undefined && !(isNum(p.heightCm) && p.heightCm >= HEIGHT_RANGE.min && p.heightCm <= HEIGHT_RANGE.max))
    || (p.track !== undefined && !(Array.isArray(p.track) && p.track.every((k) => keys.includes(k as string))))
    || (p.measurements !== undefined && !Array.isArray(p.measurements)))
    throw new ImportError('The profile in this backup is damaged.')
  if (!((p.measurements ?? []) as unknown[]).every((m) => isObj(m) && isDate(m.date) && keys.includes(m.key as string) && m.key !== 'bmi' && isNum(m.value)))
    throw new ImportError('A body measurement in this backup is damaged.')
  return p as unknown as Profile
}

function checkExercise(e: unknown): Exercise {
  if (!isObj(e) || !isStr(e.id) || !isStr(e.name) || !['weighted', 'bodyweight-reps', 'timed'].includes(e.type as string)
    || !isNum(e.repMin) || !isNum(e.repMax) || !isNum(e.incrementKg) || (e.guideId !== undefined && !isStr(e.guideId)))
    throw new ImportError(`Exercise ${isObj(e) ? String(e.id) : '?'} in this backup is damaged.`)
  return e as unknown as Exercise
}

function checkSet(s: unknown, ids: Set<string>): WorkSet {
  const id = isObj(s) ? String(s.id) : '?'
  if (!isObj(s) || !isStr(s.id) || !isNum(s.kg) || !isNum(s.reps) || typeof s.done !== 'boolean' || typeof s.warmup !== 'boolean'
    || (s.seconds !== undefined && !isNum(s.seconds)))
    throw new ImportError(`Set ${id} in this backup is damaged.`)
  if (!ids.has(s.exerciseId as string)) throw new ImportError(`Set ${id} refers to an unknown exercise.`)
  return s as unknown as WorkSet
}

function checkWorkout(w: unknown, ids: Set<string>): Workout {
  if (!isObj(w) || !isStr(w.id) || !isDate(w.date) || !Array.isArray(w.sets))
    throw new ImportError(`Workout ${isObj(w) ? String(w.id) : '?'} in this backup is damaged.`)
  w.sets.forEach((s) => checkSet(s, ids))
  return w as unknown as Workout
}

/** Parse and validate a backup file. Throws ImportError with a message fit to show the user. */
export function importJson(text: string): AppData {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new ImportError("This file isn't an Overload backup.") }
  if (!isObj(raw) || !Array.isArray(raw.exercises) || !Array.isArray(raw.workouts)) throw new ImportError("This file isn't an Overload backup.")
  if (raw.version !== 1) throw new ImportError(`This backup is from a different version (${String(raw.version)}) of Overload.`)
  const exercises = raw.exercises.map(checkExercise)
  const ids = new Set(exercises.map((e) => e.id))
  return { version: 1, profile: checkProfile(raw.profile), exercises, workouts: raw.workouts.map((w) => checkWorkout(w, ids)) }
}
