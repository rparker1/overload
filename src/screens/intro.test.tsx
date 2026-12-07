import { afterEach, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WelcomeIntro } from './WelcomeIntro'

afterEach(() => vi.unstubAllGlobals())

test('the intro loads the bar to its final weight, and tapping skips to the end', async () => {
  const user = userEvent.setup()
  render(<WelcomeIntro onStart={() => {}} />)
  expect(screen.queryByLabelText('160')).not.toBeInTheDocument()
  await user.click(screen.getByRole('img', { name: /barbell/i }))
  expect(await screen.findByLabelText('160')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Overload' })).toBeInTheDocument()
})

test('the intro carries the Overload logo at the top', () => {
  render(<WelcomeIntro onStart={() => {}} />)
  expect(screen.getByRole('img', { name: 'Overload' })).toBeInTheDocument()
})

test('with reduced motion the finished scene shows straight away', () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
  render(<WelcomeIntro onStart={() => {}} />)
  expect(screen.getByLabelText('160')).toBeInTheDocument()
})

test('Get started hands over to setup', async () => {
  const onStart = vi.fn()
  const user = userEvent.setup()
  render(<WelcomeIntro onStart={onStart} />)
  await user.click(screen.getByRole('button', { name: 'Get started' }))
  expect(onStart).toHaveBeenCalledOnce()
})

test('the intro glow carries no CSS filter (Safari draws an animated, filtered layer as a dark box)', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync('src/ui/ui.css', 'utf8')
  const rule = css.match(/\.intro-bloom\s*\{[^}]*\}/)![0]
  expect(rule).not.toMatch(/filter\s*:/)
})
