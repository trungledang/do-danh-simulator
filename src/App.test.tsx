// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Scenario } from '../shared/contract'
import App from './App'

const scenario: Scenario = {
  id: 's1',
  title: 'Mẹ thấy điểm 3.5 rồi!',
  emoji: '🩴',
  partnerName: 'Mẹ',
  persona: 'p',
  situation: 'Bối cảnh',
  opening: 'Con ra đây.',
}
vi.mock('./lib/api', () => ({ getScenarios: vi.fn(async () => [scenario]) }))

it('mở đầu ở màn chọn kịch bản', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: /dỗ dành simulator/i })).toBeInTheDocument()
})

it('chọn kịch bản thì sang màn chat, bấm quay lại thì về màn chọn', async () => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
  expect(screen.getByRole('heading', { name: /mẹ/i })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /chọn kịch bản khác/i }))
  expect(screen.getByRole('heading', { name: /dỗ dành simulator/i })).toBeInTheDocument()
})
