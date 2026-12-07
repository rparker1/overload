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

// The selected item is scaled up, which makes each wheel wider than its column; without these a finger can drag it sideways.
test('date wheels only scroll up and down', () => {
  const css = readFileSync(new URL('./ui.css', import.meta.url), 'utf8')
  const rule = css.match(/\.wheel\s*\{[^}]*\}/)[0]
  expect(rule).toMatch(/overflow-x:\s*hidden/)
  expect(rule).toMatch(/touch-action:\s*pan-y/)
})
