import { describe, expect, test } from 'vitest'
import { exportJson, importJson, ImportError } from './backup'
import { SEED_EXERCISES } from './seed'
import type { AppData } from '../domain/types'

const data: AppData = {
  version: 1,
  profile: { sex: 'female', dob: '1992-04-03', weeklyTarget: 3, bodyweights: [{ date: '2026-11-01', kg: 64 }], lastBackup: '2026-11-30' },
  exercises: SEED_EXERCISES,
  workouts: [{ id: 'w1', date: '2026-12-01', sets: [{ id: 's1', exerciseId: 'squat', kg: 80, reps: 8, done: true, warmup: false }] }],
}

const mutate = (f: (d: any) => void) => { const d = JSON.parse(exportJson(data)); f(d); return JSON.stringify(d) }
const reason = (text: string) => { try { importJson(text); return 'accepted' } catch (e) { return e instanceof ImportError ? e.message : 'wrong error type' } }

describe('backup', () => {
  test('a chosen rest time survives a backup, a damaged one is refused', () => {
    expect(reason(mutate((d) => { d.exercises[0].restSeconds = 90 }))).toBe('accepted')
    expect(reason(mutate((d) => { d.exercises[0].restSeconds = -30 }))).toMatch(/Exercise bench-press/)
    expect(reason(mutate((d) => { d.exercises[0].restSeconds = '90' }))).toMatch(/Exercise bench-press/)
  })
  test('round trip keeps everything', () => expect(importJson(exportJson(data))).toEqual(data))
  test('importJson rejects non-JSON', () => expect(reason('not json')).toMatch(/isn't an Overload backup/))
  test('importJson rejects another version', () => expect(reason(mutate((d) => { d.version = 2 }))).toMatch(/version/))
  test('importJson rejects negative kg', () =>
    expect(reason(mutate((d) => { d.workouts[0].sets[0].kg = -5 }))).toMatch(/set s1/i))
  test('importJson rejects a set for an unknown exercise', () =>
    expect(reason(mutate((d) => { d.workouts[0].sets[0].exerciseId = 'ghost' }))).toMatch(/unknown exercise/))
  test('importJson rejects a bad date', () =>
    expect(reason(mutate((d) => { d.workouts[0].date = '1st Dec' }))).toMatch(/workout w1/i))
  test('round trip keeps body tracking', () => {
    const d: AppData = { ...data, profile: { ...data.profile!, heightCm: 170, track: ['waist', 'bmi'], measurements: [{ date: '2026-12-01', key: 'waist', value: 72 }] } }
    expect(importJson(exportJson(d))).toEqual(d)
  })
  test('importJson rejects a damaged measurement', () =>
    expect(reason(mutate((d) => { d.profile.measurements = [{ date: '2026-12-01', key: 'nose', value: 3 }] }))).toMatch(/measurement/i))
  test('importJson rejects an unknown tracked measurement', () =>
    expect(reason(mutate((d) => { d.profile.track = ['shoe size'] }))).toMatch(/profile/i))
  test('importJson rejects a silly height', () =>
    expect(reason(mutate((d) => { d.profile.heightCm = -3 }))).toMatch(/profile/i))
  test('round trip keeps routines and plans', () => {
    const d: AppData = { ...data, routines: [{ id: 'r1', name: 'Push', items: [{ exerciseId: 'squat', sets: 3, kg: 100, reps: 8 }], repeat: [1, 4] }], plans: [{ date: '2026-12-08', name: '', items: [] }] }
    expect(importJson(exportJson(d))).toEqual(d)
  })
  test('importJson rejects a damaged routine', () =>
    expect(reason(mutate((d) => { d.routines = [{ id: 'r1', name: 'Push', items: [{ exerciseId: 'ghost', sets: 3 }], repeat: [] }] }))).toMatch(/routine/i))
  test('importJson rejects a damaged plan', () =>
    expect(reason(mutate((d) => { d.plans = [{ date: 'Tuesday', name: '', items: [] }] }))).toMatch(/plan/i))
  test('round trip keeps distance exercises and sets', () => {
    const run = { id: 'treadmill-run', name: 'Treadmill run', type: 'distance' as const, repMin: 0, repMax: 0, incrementKg: 0, muscle: 'cardio' as const, equipment: 'cardio-machine' as const, icon: 'treadmill' }
    const d: AppData = { ...data, exercises: [...data.exercises, run],
      workouts: [...data.workouts, { id: 'w2', date: '2026-12-02', sets: [{ id: 's2', exerciseId: 'treadmill-run', kg: 0, reps: 0, seconds: 1500, metres: 5000, done: true, warmup: false }] }],
      routines: [{ id: 'r1', name: 'Run', items: [{ exerciseId: 'treadmill-run', sets: 1, metres: 5000 }], repeat: [] }] }
    expect(importJson(exportJson(d))).toEqual(d)
  })
  test('importJson rejects negative metres', () =>
    expect(reason(mutate((d) => { d.workouts[0].sets[0].metres = -1 }))).toMatch(/set s1/i))
  test('round trip keeps workout times', () => {
    const d: AppData = { ...data, workouts: data.workouts.map((w) => ({ ...w, startedAt: 1765800000000, finishedAt: 1765804000000, activeMs: 3600000 })) }
    expect(importJson(exportJson(d))).toEqual(d)
  })
  test('importJson rejects a damaged workout time', () =>
    expect(reason(mutate((d) => { d.workouts[0].startedAt = 'six'; }))).toMatch(/workout w1/i))
  test('round trip keeps the equipment list', () => {
    const d: AppData = { ...data, profile: { ...data.profile!, equipment: ['barbell', 'Smith machine'] } }
    expect(importJson(exportJson(d))).toEqual(d)
  })
  test('importJson rejects a damaged equipment list', () =>
    expect(reason(mutate((d) => { d.profile.equipment = ['barbell', 3] }))).toMatch(/equipment/i))
  test('accepts a null profile', () => expect(reason(mutate((d) => { d.profile = null }))).toBe('accepted'))
})
