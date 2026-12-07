import { describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { DateWheel } from './DateWheel'

function Harness({ initial, spy }: { initial: string; spy: (v: string) => void }) {
  const [v, setV] = useState(initial)
  return <DateWheel label="Date of birth" value={v} onChange={(n) => { setV(n); spy(n) }} />
}
const pick = (list: string, option: string) =>
  fireEvent.click(within(screen.getByRole('listbox', { name: list })).getByRole('option', { name: option }))

describe('DateWheel', () => {
  test('is a labelled group of day, month and year wheels', () => {
    render(<Harness initial="1996-01-01" spy={() => {}} />)
    const group = screen.getByRole('group', { name: 'Date of birth' })
    expect(within(group).getAllByRole('listbox').map((l) => l.getAttribute('aria-label'))).toEqual(['Day', 'Month', 'Year'])
  })
  test('picking day, month and year emits an ISO date', () => {
    const spy = vi.fn()
    render(<Harness initial="1996-01-01" spy={spy} />)
    pick('Year', '1990'); pick('Month', 'May'); pick('Day', '17')
    expect(spy).toHaveBeenLastCalledWith('1990-05-17')
  })
  test('the selected option is marked', () => {
    render(<Harness initial="1996-03-09" spy={() => {}} />)
    expect(within(screen.getByRole('listbox', { name: 'Month' })).getByRole('option', { name: 'Mar' })).toHaveAttribute('aria-selected', 'true')
  })
  test('day is clamped when the month is shorter', () => {
    const spy = vi.fn()
    render(<Harness initial="1990-01-31" spy={spy} />)
    pick('Month', 'Feb')
    expect(spy).toHaveBeenLastCalledWith('1990-02-28')
  })
  test('leap years allow 29 February', () => {
    const spy = vi.fn()
    render(<Harness initial="1992-01-31" spy={spy} />)
    pick('Month', 'Feb')
    expect(spy).toHaveBeenLastCalledWith('1992-02-29')
  })
  test('years run from 100 to 10 years ago', () => {
    render(<Harness initial="1996-01-01" spy={() => {}} />)
    const years = within(screen.getByRole('listbox', { name: 'Year' })).getAllByRole('option').map((o) => Number(o.textContent))
    const now = new Date().getFullYear()
    expect(Math.max(...years)).toBe(now - 10)
    expect(Math.min(...years)).toBe(now - 100)
  })
})
