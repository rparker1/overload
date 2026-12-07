// @vitest-environment node
import { expect, test } from 'vitest'
import { recolour, toGuide } from './build-guides.mjs'

const raw = (over = {}) => ({
  id: '0042', title: 'Bench Press: Barbell', primary: ['pectoralis major'], secondary: ['triceps brachii'],
  equipment: ['bench', 'barbell'], steps: ['Lie on a flat bench.'], svg: ['svg/0042-relaxation.svg', 'svg/0042-tension.svg'], ...over,
})

test('toGuide keeps what the app shows and points at the recoloured files', () => {
  expect(toGuide(raw())).toEqual({
    id: '0042', title: 'Bench Press: Barbell', type: 'weighted', primary: ['pectoralis major'], secondary: ['triceps brachii'],
    equipment: ['bench', 'barbell'], steps: ['Lie on a flat bench.'], images: ['0042-relaxation.svg', '0042-tension.svg'],
  })
})

test('toGuide treats bar, bench and bodyweight-only kit as a bodyweight exercise', () => {
  expect(toGuide(raw({ equipment: ['body', 'pull-up bar'] })).type).toBe('bodyweight-reps')
  expect(toGuide(raw({ equipment: ['dumbbells', 'bench: incline'] })).type).toBe('weighted')
})

test('recolour removes the white background and turns dark lines light', () => {
  const svg = '<svg><g fill="#FFF"><path/></g><g fill="#fff"/><g fill="#333"><path/></g><g fill="#2e2e2c"/></svg>'
  expect(recolour(svg)).toBe('<svg><g fill="none"><path/></g><g fill="none"/><g fill="#F4F4F5"><path/></g><g fill="#F4F4F5"/></svg>')
})
