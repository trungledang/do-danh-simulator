// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resendCode, verifyEmail } from '../../lib/api'
import { ApiRequestError } from '../../lib/apiError'
import VerifyCode from './VerifyCode'

vi.mock('../../lib/api')
const pending = { pendingId: 'p1', email: 'ban@example.com', resendAfterSeconds: 60 }

beforeEach(() => vi.resetAllMocks())
afterEach(() => vi.useRealTimers())

const setup = (resendAfterSeconds = 60) => {
  const onVerified = vi.fn()
  render(
    <VerifyCode purpose="register" pending={{ ...pending, resendAfterSeconds }} onVerified={onVerified} onChangeEmail={() => {}} />,
  )
  return { onVerified, input: screen.getByLabelText('Mã 6 số') }
}

it('dán cả mã có dấu cách: tự gửi', async () => {
  vi.mocked(verifyEmail).mockResolvedValue({ user: { displayName: 'a', avatar: '🍜', email: 'b', hasGoogle: false } })
  const { input } = setup()
  await userEvent.click(input)
  await userEvent.paste('Mã: 482 019')
  expect(verifyEmail).toHaveBeenCalledExactlyOnceWith({ pendingId: 'p1', code: '482019' })
})

it('thiếu số thì không gọi server', async () => {
  const { input } = setup()
  await userEvent.type(input, '48a2{Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent('Nhập đủ 6 số')
  expect(verifyEmail).not.toHaveBeenCalled()
})

it('mã sai: báo số lần còn lại, xoá ô để gõ lại ngay', async () => {
  vi.mocked(verifyEmail).mockRejectedValue(new ApiRequestError(400, 'Mã chưa đúng, còn 4 lần thử', { field: 'code' }))
  const { input, onVerified } = setup()
  await userEvent.type(input, '111111')
  expect(await screen.findByRole('alert')).toHaveTextContent('còn 4 lần thử')
  expect(input).toHaveValue('')
  expect(input).toHaveFocus()
  expect(onVerified).not.toHaveBeenCalled()
})

it('gửi lại: khoá và đếm ngược 60 giây, gửi xong đếm lại từ đầu', async () => {
  vi.useFakeTimers()
  vi.mocked(resendCode).mockResolvedValue(pending)
  setup()
  expect(screen.getByRole('button', { name: 'Gửi lại mã sau 1:00' })).toBeDisabled()
  act(() => void vi.advanceTimersByTime(18_000))
  expect(screen.getByRole('button', { name: 'Gửi lại mã sau 0:42' })).toBeDisabled()
  act(() => void vi.advanceTimersByTime(42_000))
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Gửi lại mã' })))
  expect(resendCode).toHaveBeenCalledWith('p1')
  expect(screen.getByText('Đã gửi mã mới')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gửi lại mã sau 1:00' })).toBeDisabled()
})

it('gửi lại bị lỗi thì báo, vẫn bấm lại được', async () => {
  vi.mocked(resendCode).mockRejectedValue(new Error('Chưa gửi được email'))
  setup(0)
  await userEvent.click(screen.getByRole('button', { name: 'Gửi lại mã' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa gửi được email')
  expect(screen.getByRole('button', { name: 'Gửi lại mã' })).toBeEnabled()
})
