import { expect, test } from 'vitest'
import { fit } from './shrink'

test('fit keeps the shape and brings the long side down to 1600, never up', () => {
  expect(fit(4032, 3024)).toEqual({ w: 1600, h: 1200 })
  expect(fit(3024, 4032)).toEqual({ w: 1200, h: 1600 })
  expect(fit(800, 600)).toEqual({ w: 800, h: 600 })
})
