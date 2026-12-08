import { expect, test } from 'vitest'
import { drawingCredit, guideIdFor } from './guides'
import { importJson, exportJson } from './backup'
import { app, exercise } from '../domain/fixtures'

test('seeded exercises stored before guides existed still find their guide', () => {
  const { guideId: _, ...stored } = exercise('bench-press')
  expect(guideIdFor(stored)).toBe('0042')
  expect(guideIdFor({ ...exercise('overhead-press') })).toBeUndefined()
  expect(guideIdFor({ id: 'x', name: 'Cable fly', type: 'weighted', repMin: 8, repMax: 12, incrementKg: 2.5, guideId: '0047' })).toBe('0047')
})

test('backups keep a guide link and reject a damaged one', () => {
  const d = app([])
  expect(importJson(exportJson(d)).exercises[0].guideId).toBe('0042')
  const bad = { ...d, exercises: [{ ...d.exercises[0], guideId: 42 }] }
  expect(() => importJson(JSON.stringify(bad))).toThrow(/damaged/)
})

test('each drawing is credited to whoever drew it', () => {
  expect(drawingCredit(undefined)).toBe('Drawing and steps: Everkinetic, CC BY-SA 4.0')
  expect(drawingCredit(['wger-73.png', 'wger-75.png'])).toBe('Drawing: Everkinetic via wger.de, CC BY-SA 3.0. Steps: Everkinetic, CC BY-SA 4.0')
  expect(drawingCredit(['wger-196.png', 'wger-195.png'])).toBe('Drawing: wger.de, CC BY-SA 3.0. Steps: Everkinetic, CC BY-SA 4.0')
})
