import { expect, test } from 'vitest'
import guides from './guides.json'
import { CATALOGUE, DEFAULT_EQUIPMENT, addEquipment, allExercises, equipmentLabel, filterExercises, myEquipment, removeEquipment } from './catalogue'
import { SEED_EXERCISES } from './seed'
import { regionsFor } from '../domain/fatigue'
import type { Exercise } from '../domain/types'

const all = allExercises([])
const names = (xs: Exercise[]) => xs.map((x) => x.name)

test('the catalogue has the common exercises, each id once, every guide real', () => {
  expect(CATALOGUE.length).toBeGreaterThanOrEqual(70)
  expect(new Set(CATALOGUE.map((e) => e.id)).size).toBe(CATALOGUE.length)
  const ids = new Set((guides as { id: string }[]).map((g) => g.id))
  for (const e of CATALOGUE) if (e.guideId) expect(ids.has(e.guideId), e.name).toBe(true)
  for (const e of CATALOGUE) expect(e.muscle && e.equipment, e.name).toBeTruthy()
})
test('the seed exercises keep their ids', () => {
  for (const s of SEED_EXERCISES) expect(CATALOGUE.find((c) => c.id === s.id), s.id).toBeTruthy()
})
test('search matches every word in any order', () => {
  expect(names(filterExercises(all, { q: 'curl ham' }))).toEqual(['Hammer curl'])
  expect(names(filterExercises(all, { q: '  PULLDOWN ' }))).toContain('Lat pulldown')
})
test('filters by body part group and equipment', () => {
  expect(names(filterExercises(all, { group: 'back', equipment: 'cable' }))).toEqual(['Lat pulldown', 'Seated cable row', 'Straight-arm pulldown'])
  expect(filterExercises(all, { group: 'arms' }).every((e) => e.muscle === 'biceps' || e.muscle === 'triceps')).toBe(true)
  expect(names(filterExercises(all, { group: 'cardio' }))).toContain('Treadmill run')
})
test("the user's own exercises join the list, and their copy of a built-in wins", () => {
  const sled: Exercise = { id: 'sled-push', name: 'Sled push', type: 'distance', repMin: 0, repMax: 0, incrementKg: 0, muscle: 'quads', equipment: 'machine' }
  const bench = { ...CATALOGUE.find((e) => e.id === 'bench-press')!, repMax: 6 }
  const list = allExercises([sled, bench])
  expect(list.find((e) => e.id === 'sled-push')).toMatchObject({ custom: true })
  expect(list.find((e) => e.id === 'bench-press')).toMatchObject({ repMax: 6, custom: false })
  expect(list.filter((e) => e.id === 'bench-press')).toHaveLength(1)
})
test('an exercise without a guide still lights its body part', () => {
  const ex: Exercise = { id: 'x', name: 'X', type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5, muscle: 'glutes' }
  expect(regionsFor(ex, [])?.primary).toEqual(['gluteal'])
  expect(regionsFor({ ...ex, muscle: 'cardio' }, [])).toBeNull()
  expect(regionsFor({ ...ex, guideId: '0122' }, [])).toBeNull() // has a guide that hasn't loaded yet
})

test('equipment: defaults until changed, names added once, built-ins come back by name', () => {
  expect(myEquipment(null)).toEqual(DEFAULT_EQUIPMENT)
  const list = addEquipment(['barbell'], '  Smith   machine ')!
  expect(list).toEqual(['barbell', 'Smith machine'])
  expect(addEquipment(list, 'smith machine')).toBeNull()
  expect(addEquipment(list, 'BARBELL')).toBeNull()
  expect(addEquipment(list, '   ')).toBeNull()
  expect(addEquipment(list, 'No equipment')).toBeNull()
  expect(addEquipment(list, 'x'.repeat(31))).toBeNull()
  expect(addEquipment(removeEquipment(list, 'barbell'), 'barbell')).toEqual(['Smith machine', 'barbell'])
  expect(addEquipment([], 'Cardio machine')).toEqual(['cardio-machine'])
  expect([equipmentLabel('cable'), equipmentLabel('Smith machine')]).toEqual(['Cable', 'Smith machine'])
})
test('filters by an equipment name the user added', () => {
  const smith: Exercise = { id: 'smith-squat', name: 'Smith squat', type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5, muscle: 'quads', equipment: 'Smith machine' }
  expect(names(filterExercises(allExercises([smith]), { equipment: 'Smith machine' }))).toEqual(['Smith squat'])
})
