import { expect, test } from 'vitest'
import { decodePng, encodePng, recolourPixels, shrink } from './recolour-png.mjs'

test('white sheet becomes transparent, dark lines become opaque light lines', () => {
  const out = recolourPixels(new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 128]))
  expect([...out]).toEqual([0xf4, 0xf4, 0xf5, 0, 0xf4, 0xf4, 0xf5, 255, 0xf4, 0xf4, 0xf5, 128])
})
test('PNG encode and decode round-trip', () => {
  const rgba = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
  expect(decodePng(encodePng({ width: 2, height: 2, rgba }))).toEqual({ width: 2, height: 2, rgba })
})
test('shrink averages blocks down to the longest side', () => {
  const rgba = new Uint8Array(4 * 4 * 4).fill(200)
  const s = shrink({ width: 4, height: 4, rgba }, 2)
  expect([s.width, s.height]).toEqual([2, 2])
  expect(s.rgba[0]).toBe(200)
})
