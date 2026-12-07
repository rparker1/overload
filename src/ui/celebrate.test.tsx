import { describe, expect, test, vi, afterEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LevelUp } from './LevelUp'

const setReduced = (on: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
afterEach(() => vi.unstubAllGlobals())

describe('LevelUp', () => {
  test('shows the new level and dismisses on tap', () => {
    setReduced(false)
    const onDone = vi.fn()
    render(<LevelUp level={8} onDone={onDone} />)
    expect(screen.getByText('Level 8')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-particle]').length).toBeGreaterThan(0)
    expect(document.querySelectorAll('[data-particle]').length).toBeLessThanOrEqual(40)
    fireEvent.click(screen.getByRole('dialog'))
    expect(onDone).toHaveBeenCalled()
  })
  test('reduced motion renders no particles', () => {
    setReduced(true)
    render(<LevelUp level={8} onDone={() => {}} />)
    expect(document.querySelectorAll('[data-particle]').length).toBe(0)
  })
})
