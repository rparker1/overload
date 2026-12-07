import { describe, expect, test, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TrendChart } from './TrendChart'
import { Ring } from './Ring'
import { Nav } from './Nav'

const attrs = (c: HTMLElement) => [...c.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((a) => a.value)).join(' ')

describe('TrendChart', () => {
  test('one point renders without NaN', () => {
    const { container } = render(<TrendChart history={[{ day: 100, value: 80 }]} />)
    expect(attrs(container)).not.toMatch(/NaN|Infinity/)
  })
  test('flat history with a projection renders without NaN', () => {
    const { container } = render(<TrendChart history={[{ day: 1, value: 50 }, { day: 2, value: 50 }]} projection={[{ day: 30, mid: 50, lo: 50, hi: 50 }]} />)
    expect(attrs(container)).not.toMatch(/NaN|Infinity/)
  })
})

describe('Ring', () => {
  const offset = (v: number) => render(<Ring value={v} size={100} />).container.querySelector('[data-arc]')!.getAttribute('data-arc')
  test('clamps above 1', () => expect(offset(1.7)).toBe('1'))
  test('clamps below 0', () => expect(offset(-0.3)).toBe('0'))
})

describe('Nav', () => {
  test('every button is labelled and the trophy opens rank', () => {
    const onChange = vi.fn()
    render(<Nav tab="home" onChange={onChange} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.every((b) => b.getAttribute('aria-label'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Rank' }))
    expect(onChange).toHaveBeenCalledWith('rank')
  })
  test('current tab is marked', () => {
    render(<Nav tab="log" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Workout' })).toHaveAttribute('aria-current', 'page')
  })
})
