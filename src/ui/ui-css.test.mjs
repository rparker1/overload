// @vitest-environment node
// Plain JS so it can read the stylesheet with Node's fs; the app's type check (tsconfig.app) only covers .ts/.tsx.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// iPhone Safari draws a CSS filter on (or around) an animating element as a dark box, so the intro's moving parts use none.
test('nothing in the intro or logo uses a CSS filter (backdrop blur on the static tile is fine)', () => {
  const css = readFileSync(new URL('./ui.css', import.meta.url), 'utf8')
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel]) => /\.intro|\.logo\b|\.logo /.test(sel))
  expect(rules.length).toBeGreaterThan(5)
  const filtered = rules.filter(([, , body]) => /(^|[;\s])filter\s*:/.test(body)).map(([, sel]) => sel.trim())
  expect(filtered).toEqual([])
})
