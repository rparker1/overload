import { expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'

test('first run: welcome → profile → home at level 1 → log a set → 35 XP', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Get started' }))
  await user.click(await screen.findByRole('button', { name: 'Male' }))
  const dob = await screen.findByRole('group', { name: 'Date of birth' })
  await user.click(within(within(dob).getByRole('listbox', { name: 'Year' })).getByRole('option', { name: '1990' }))
  await user.click(within(within(dob).getByRole('listbox', { name: 'Month' })).getByRole('option', { name: 'May' }))
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.type(await screen.findByLabelText('Bodyweight (kg)'), '80')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.click(await screen.findByRole('button', { name: 'Start' }))

  expect(await screen.findByText(/Level 1 → 2/)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Log' }))
  await user.click(await screen.findByRole('button', { name: 'Squat' }))
  await user.type(await screen.findByLabelText('Weight (kg)'), '100')
  await user.type(screen.getByLabelText('Reps'), '8')
  await user.click(screen.getByRole('button', { name: 'Log set' }))
  expect(await screen.findByText('100 kg × 8')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Home' }))
  const xp = await screen.findByTestId('xp-total')
  expect(within(xp).getByLabelText('35')).toBeInTheDocument()
}, 15000)
