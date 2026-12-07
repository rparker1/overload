// Builds exercise guides from the Everkinetic dataset (CC BY-SA 4.0, https://github.com/everkinetic/data).
// Usage: node scripts/build-guides.mjs path/to/everkinetic/dist
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BODYWEIGHT_KIT = new Set(['body', 'bar', 'pull-up bar', 'parallel bars', 'bench', 'flat bench', 'towel'])

export function toGuide(r) {
  return {
    id: r.id, title: r.title,
    type: r.equipment.every((e) => BODYWEIGHT_KIT.has(e)) ? 'bodyweight-reps' : 'weighted',
    primary: r.primary, secondary: r.secondary, equipment: r.equipment, steps: r.steps,
    images: (r.svg ?? []).map((p) => basename(p)),
  }
}

// drawings are dark lines on a white sheet; the app is dark, so drop the sheet and draw in the app's text colour
export const recolour = (svg) => svg.replace(/fill="(#[0-9a-fA-F]{3,6})"/g, (_, c) => (/^#f{3}(f{3})?$/i.test(c) ? 'fill="none"' : 'fill="#F4F4F5"'))

function main(dist) {
  const raw = JSON.parse(readFileSync(join(dist, 'exercises.json'), 'utf8'))
  const outDir = fileURLToPath(new URL('../public/guides/', import.meta.url))
  mkdirSync(outDir, { recursive: true })
  const guides = raw.map(toGuide).map((g) => ({ ...g, images: g.images.filter((f) => existsSync(join(dist, 'svg', f))) }))
  for (const g of guides) for (const f of g.images) writeFileSync(join(outDir, f), recolour(readFileSync(join(dist, 'svg', f), 'utf8')))
  writeFileSync(new URL('../src/data/guides.json', import.meta.url), JSON.stringify(guides) + '\n')
  console.log(`wrote ${guides.length} guides, ${guides.reduce((n, g) => n + g.images.length, 0)} drawings`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2])
