import { expect, test } from 'vitest'
import { CATALOGUE } from '../data/catalogue'
import { routineDiff, routineItems } from './routine-sync'
import type { Routine, Session, SessionSet } from './types'

const exs = CATALOGUE
let n = 0
const set = (kg: number | null, reps: number | null, done = true, extra: Partial<SessionSet> = {}): SessionSet => ({ id: `s${n++}`, kg, reps, warmup: false, done, ...extra })
const session = (items: Session['items'], routineId?: string): Session => ({ date: '2026-12-15', name: 'Push', startedAt: 0, elapsedMs: 0, runningSince: 0, items, ...(routineId ? { routineId } : {}) })
const routine = (items: Routine['items']): Routine => ({ id: 'r1', name: 'Push', items, repeat: [1] })

test('a new routine keeps the exercises done, with their set counts and open weight and reps', () => {
  const s = session([
    { exerciseId: 'bench-press', sets: [set(60, 8), set(60, 8), set(60, 7, false)] },
    { exerciseId: 'squat', sets: [set(100, 5, false)] }, // never ticked: not done, not saved
    { exerciseId: 'plank', sets: [set(null, 60, true, { warmup: true }), set(null, 60)] },
  ])
  expect(routineItems(s, exs)).toEqual([{ exerciseId: 'bench-press', sets: 3 }, { exerciseId: 'plank', sets: 1 }])
})

test('a routine workout done as planned has no changes, even with a set skipped or open values filled by the suggestion', () => {
  const r = routine([{ exerciseId: 'bench-press', sets: 3, kg: 60, reps: 8 }, { exerciseId: 'squat', sets: 3 }])
  const s = session([
    { exerciseId: 'bench-press', sets: [set(60, 8), set(60, 7), set(60, null, false)] },
    { exerciseId: 'squat', sets: [set(102.5, 6), set(102.5, 6), set(102.5, 6)] },
  ], 'r1')
  expect(routineDiff(r, s, exs)).toEqual({ items: r.items, changes: [] })
})

test('added sets, added and removed exercises, and a new pinned weight are changes; the update carries them', () => {
  const r = routine([{ exerciseId: 'bench-press', sets: 3, kg: 60, reps: 8 }, { exerciseId: 'squat', sets: 3 }, { exerciseId: 'plank', sets: 2, reps: 60 }])
  const s = session([
    { exerciseId: 'bench-press', sets: [set(62.5, 8), set(62.5, 8), set(60, 9), set(60, 8)] },
    { exerciseId: 'plank', sets: [set(null, 75), set(null, 60)] },
    { exerciseId: 'face-pull', sets: [set(20, 12)] },
  ], 'r1')
  const { items, changes } = routineDiff(r, s, exs)
  expect(changes).toEqual([
    { kind: 'sets', exerciseId: 'bench-press', from: 3, to: 4 },
    { kind: 'kg', exerciseId: 'bench-press', from: 60, to: 62.5 },
    { kind: 'reps', exerciseId: 'plank', from: 60, to: 75 },
    { kind: 'added', exerciseId: 'face-pull' },
    { kind: 'removed', exerciseId: 'squat' },
  ])
  expect(items).toEqual([
    { exerciseId: 'bench-press', sets: 4, kg: 62.5, reps: 8 },
    { exerciseId: 'plank', sets: 2, reps: 75 },
    { exerciseId: 'face-pull', sets: 1 },
  ])
})

test("a routine item whose exercise is gone is kept and not reported", () => {
  const r = routine([{ exerciseId: 'deleted-thing', sets: 3 }, { exerciseId: 'squat', sets: 3 }])
  const s = session([{ exerciseId: 'squat', sets: [set(100, 5), set(100, 5), set(100, 5)] }], 'r1')
  expect(routineDiff(r, s, exs)).toEqual({ items: [{ exerciseId: 'squat', sets: 3 }, { exerciseId: 'deleted-thing', sets: 3 }], changes: [] })
})
