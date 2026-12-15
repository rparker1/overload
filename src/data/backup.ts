import { HEIGHT_RANGE, MEASURES } from '../domain/body'
import type { AppData, Exercise, Plan, PlanItem, Profile, Routine, WorkSet, Workout } from '../domain/types'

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
  if (p.equipment !== undefined && !(Array.isArray(p.equipment) && p.equipment.every((k) => isStr(k) && k.length <= 100)))
    throw new ImportError('The equipment list in this backup is damaged.')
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
  if (!isObj(e) || !isStr(e.id) || !isStr(e.name) || !['weighted', 'bodyweight-reps', 'timed', 'distance'].includes(e.type as string)
    || !isNum(e.repMin) || !isNum(e.repMax) || !isNum(e.incrementKg)
    || (['guideId', 'muscle', 'equipment', 'icon'] as const).some((k) => e[k] !== undefined && !isStr(e[k]))
    || (e.images !== undefined && !(Array.isArray(e.images) && e.images.every(isStr)))
    || (e.restSeconds !== undefined && !(isNum(e.restSeconds) && e.restSeconds >= 0 && e.restSeconds <= 3600)))
    throw new ImportError(`Exercise ${isObj(e) ? String(e.id) : '?'} in this backup is damaged.`)
  return e as unknown as Exercise
}

function checkSet(s: unknown, ids: Set<string>): WorkSet {
  const id = isObj(s) ? String(s.id) : '?'
  if (!isObj(s) || !isStr(s.id) || !isNum(s.kg) || !isNum(s.reps) || typeof s.done !== 'boolean' || typeof s.warmup !== 'boolean'
    || (s.seconds !== undefined && !isNum(s.seconds)) || (s.metres !== undefined && !isNum(s.metres)))
    throw new ImportError(`Set ${id} in this backup is damaged.`)
  if (!ids.has(s.exerciseId as string)) throw new ImportError(`Set ${id} refers to an unknown exercise.`)
  return s as unknown as WorkSet
}

function checkWorkout(w: unknown, ids: Set<string>): Workout {
  if (!isObj(w) || !isStr(w.id) || !isDate(w.date) || !Array.isArray(w.sets)
    || (['startedAt', 'finishedAt', 'activeMs'] as const).some((k) => w[k] !== undefined && !isNum(w[k])))
    throw new ImportError(`Workout ${isObj(w) ? String(w.id) : '?'} in this backup is damaged.`)
  w.sets.forEach((s) => checkSet(s, ids))
  return w as unknown as Workout
}

const isItem = (it: unknown, ids: Set<string>): it is PlanItem => isObj(it) && ids.has(it.exerciseId as string) && isNum(it.sets, 1)
  && (it.kg === undefined || isNum(it.kg)) && (it.reps === undefined || isNum(it.reps)) && (it.metres === undefined || isNum(it.metres))

function checkRoutine(r: unknown, ids: Set<string>): Routine {
  if (!isObj(r) || !isStr(r.id) || typeof r.name !== 'string' || !Array.isArray(r.items) || !r.items.every((it) => isItem(it, ids))
    || !Array.isArray(r.repeat) || !r.repeat.every((n) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 7))
    throw new ImportError(`Routine ${isObj(r) ? String(r.name || r.id) : '?'} in this backup is damaged.`)
  return r as unknown as Routine
}

function checkPlan(p: unknown, ids: Set<string>): Plan {
  if (!isObj(p) || !isDate(p.date) || typeof p.name !== 'string' || !Array.isArray(p.items) || !p.items.every((it) => isItem(it, ids))
    || (p.routineId !== undefined && !isStr(p.routineId)))
    throw new ImportError(`The plan for ${isObj(p) ? String(p.date) : '?'} in this backup is damaged.`)
  return p as unknown as Plan
}

/** Parse and validate a backup file. Throws ImportError with a message fit to show the user. */
export function importJson(text: string): AppData {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new ImportError("This file isn't an Overload backup.") }
  if (!isObj(raw) || !Array.isArray(raw.exercises) || !Array.isArray(raw.workouts)) throw new ImportError("This file isn't an Overload backup.")
  if (raw.version !== 1) throw new ImportError(`This backup is from a different version (${String(raw.version)}) of Overload.`)
  const exercises = raw.exercises.map(checkExercise)
  const ids = new Set(exercises.map((e) => e.id))
  const list = (v: unknown, what: string) => {
    if (v === undefined) return undefined
    if (!Array.isArray(v)) throw new ImportError(`The ${what} in this backup are damaged.`)
    return v
  }
  const routines = list(raw.routines, 'routines')?.map((r) => checkRoutine(r, ids))
  const plans = list(raw.plans, 'plans')?.map((p) => checkPlan(p, ids))
  return {
    version: 1, profile: checkProfile(raw.profile), exercises, workouts: raw.workouts.map((w) => checkWorkout(w, ids)),
    ...(routines ? { routines } : {}), ...(plans ? { plans } : {}),
  }
}
