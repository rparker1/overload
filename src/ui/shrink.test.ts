import { expect, test, vi } from 'vitest'
import { decode, fit } from './shrink'

test('fit keeps the shape and brings the long side down to 1600, never up', () => {
  expect(fit(4032, 3024)).toEqual({ w: 1600, h: 1200 })
  expect(fit(3024, 4032)).toEqual({ w: 1200, h: 1600 })
  expect(fit(800, 600)).toEqual({ w: 800, h: 600 })
})

test('decode falls back to a plain decode where the browser refuses the orientation option', async () => {
  const bmp = { width: 1, height: 1 }
  globalThis.createImageBitmap = vi.fn(async (_f: unknown, o?: object) => { if (o) throw new TypeError('bad option'); return bmp }) as never
  expect(await decode(new Blob())).toBe(bmp)
})
