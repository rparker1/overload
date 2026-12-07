import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import guides from '../data/guides.json'
import type { Guide } from '../data/guides'
import { CATALOGUE } from '../data/catalogue'
import { ExerciseThumb } from './ExerciseThumb'

const ex = (name: string) => CATALOGUE.find((e) => e.name === name)!
const thumb = (name: string) => render(<ExerciseThumb ex={ex(name)} guides={guides as Guide[]} />).container

test('a guide drawing when there is one', () =>
  expect(thumb('Seated cable row').querySelector('img')?.getAttribute('src')).toMatch(/0025-relaxation\.svg$/))
test('a borrowed drawing for lat pulldown', () =>
  expect(thumb('Lat pulldown').querySelector('img')?.getAttribute('src')).toMatch(/0093-relaxation\.svg$/))
test('a recoloured Everkinetic PNG where the guide has none', () =>
  expect(thumb('Pec deck').querySelector('img')?.getAttribute('src')).toMatch(/wger-112\.png$/))
test('an icon for cardio and anything else without a drawing', () => {
  expect(thumb('Treadmill run').querySelector('svg.tabler-icon-treadmill')).not.toBeNull()
  expect(thumb('Face pull').querySelector('svg.tabler-icon-barbell')).not.toBeNull()
  expect(thumb('Burpee').querySelector('svg.tabler-icon-stretching')).not.toBeNull()
})
test('every built-in exercise gets a drawing or an icon', () => {
  for (const e of CATALOGUE) {
    const c = render(<ExerciseThumb ex={e} guides={guides as Guide[]} />).container
    expect(c.querySelector('img, svg'), e.name).not.toBeNull()
  }
})

test('the how-to sheet shows borrowed drawings when the guide has none', async () => {
  const { GuideSheet } = await import('./GuideSheet')
  const { findByAltText } = render(<GuideSheet guideId="0047" images={['wger-112.png', 'wger-111.png']} onClose={() => {}} />)
  expect((await findByAltText('Start position')).getAttribute('src')).toMatch(/wger-112\.png$/)
})
