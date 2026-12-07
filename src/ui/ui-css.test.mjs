// @vitest-environment node
// Plain JS so it can read the stylesheet with Node's fs; the app's type check (tsconfig.app) only covers .ts/.tsx.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('the intro glow carries no CSS filter (Safari draws an animated, filtered layer as a dark box)', () => {
  const css = readFileSync(new URL('./ui.css', import.meta.url), 'utf8')
  const rule = css.match(/\.intro-bloom\s*\{[^}]*\}/)[0]
  expect(rule).not.toMatch(/filter\s*:/)
})
