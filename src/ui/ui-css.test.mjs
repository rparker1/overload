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

// iOS 26 home-screen apps report a viewport ~62pt shorter than the screen, so 100% and fixed bottoms stop above the home bar.
test('home-screen mode sizes the app and its bottom-anchored parts from the full screen', () => {
  const css = ['./ui.css', './workout.css'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
  const blocks = [...css.matchAll(/@media \(display-mode: standalone\)\s*\{((?:[^{}]*\{[^}]*\})*)\s*\}/g)].map((m) => m[1]).join('\n')
  const rule = (sel) => blocks.match(new RegExp(`(^|[\\s,])${sel.replace('.', '\\.')}[\\s,{][^{]*\\{([^}]*)\\}`))?.[2] ?? ''
  expect(rule('.app')).toMatch(/height:\s*100vh/)
  for (const sel of ['.nav', '.xp-floats', '.resume-bar', '.levelup', '.sheet-backdrop', '.wm']) {
    expect(rule(sel), sel).toMatch(/bottom:\s*calc\([^;]*100% - 100vh\)/)
  }
})

// iPhone zooms the page into any form field whose text is under 16px, and doesn't zoom back out.
test('no input or select is styled below 16px', () => {
  const css = ['./ui.css', './workout.css'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
  const small = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, sel, body]) => /\b(input|select|textarea)\b/.test(sel) && /font-size:\s*(\d+(\.\d+)?)px/.test(body) && Number(body.match(/font-size:\s*(\d+(\.\d+)?)px/)[1]) < 16)
    .map(([, sel]) => sel.trim())
  expect(small).toEqual([])
  expect(css).toMatch(/\.rest-pick select\s*\{[^}]*font-size:\s*16px/) // it would otherwise inherit 12px from its label
})

// The keyboard covers the bottom of the screen, so the exercise picker stays full height and its results start at the top.
test('the tall sheet fills the visible height', () => {
  const css = readFileSync(new URL('./ui.css', import.meta.url), 'utf8')
  expect(css).toMatch(/\.sheet-tall\s*\{[^}]*height:\s*calc\(100dvh/)
})
