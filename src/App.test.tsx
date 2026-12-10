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
vi.mock('./lib/api', () => ({
  getScenarios: vi.fn(async () => [scenario]),
  postHint: vi.fn(),
  postTurn: vi.fn(async () => ({
    reply: 'Thôi được rồi, mẹ tha.',
    delta: 30,
    emotion: 'happy',
    score: 100,
    status: 'won',
    reasons: ['✓ Nhận lỗi cụ thể'],
    secretWish: 'Muốn con gọi điện hỏi han',
  })),
}))
vi.mock('./lib/pacing', () => ({
  REAL_PACING: { seenMs: 0, typingMs: () => 0 },
  sleep: (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
}))

it('mở đầu ở màn chọn kịch bản', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: /dỗ dành simulator/i })).toBeInTheDocument()
})

it('chọn kịch bản thì sang màn chat, bấm quay lại thì về màn chọn', async () => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
  expect(screen.getByRole('heading', { name: /mẹ/i })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /quay lại/i }))
  expect(screen.getByRole('heading', { name: /dỗ dành simulator/i })).toBeInTheDocument()
})

it('thắng thì sang màn kết quả; Chơi lại bắt đầu ván mới cùng kịch bản', async () => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
  await userEvent.type(screen.getByRole('textbox', { name: /tin nhắn/i }), 'Con xin lỗi mẹ{Enter}')
  expect(await screen.findByRole('heading', { name: /mẹ đã tha thứ sau 1 lượt/i })).toBeInTheDocument()
  expect(screen.getByText('Muốn con gọi điện hỏi han')).toBeInTheDocument()
  expect(screen.getByText(/điểm mạnh của bạn/i)).toHaveTextContent('✓ Nhận lỗi cụ thể ×1')
  await userEvent.click(screen.getByRole('button', { name: /chơi lại/i }))
  expect(screen.getByText('Lượt 0/10')).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: /điểm tha thứ/i })).toHaveAttribute('aria-valuenow', '30')
})
