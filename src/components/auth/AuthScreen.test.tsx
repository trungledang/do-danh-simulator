// @vitest-environment jsdom
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../../../shared/contract'
import { login, register, requestPasswordReset, resetPassword, verifyEmail } from '../../lib/api'
import { ApiRequestError } from '../../lib/apiError'
import type { AuthMode } from '../../lib/routes'
import AuthScreen from './AuthScreen'

vi.mock('../../lib/api')
const me: Me = { displayName: 'Phở Bò', avatar: '🐱', email: 'ban@example.com', hasGoogle: false }
const pending = { pendingId: 'p1', email: 'ban@example.com', resendAfterSeconds: 60 }

beforeEach(() => vi.resetAllMocks())

function setup(initialMode: AuthMode) {
  const handlers = { onSignedIn: vi.fn(), onPlayAsGuest: vi.fn() }
  // Giữ chỗ cho App: nhớ form nào đang mở, ← ở bước nhập mã thì về lại form
  function Host() {
    const [mode, setMode] = useState(initialMode)
    const [isVerifying, setIsVerifying] = useState(false)
    return (
      <AuthScreen
        mode={mode}
        onModeChange={setMode}
        isVerifying={isVerifying}
        onVerifyStart={() => setIsVerifying(true)}
        onBack={() => setIsVerifying(false)}
        {...handlers}
      />
    )
  }
  render(<Host />)
  return handlers
}
const type = (label: string, text: string) => userEvent.type(screen.getByLabelText(label), text)
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

describe('đăng ký', () => {
  it('điền đủ: gửi đúng dữ liệu, nhập mã xong thì vào game', async () => {
    vi.mocked(register).mockResolvedValue(pending)
    vi.mocked(verifyEmail).mockResolvedValue({ user: me })
    const { onSignedIn } = setup('register')
    await userEvent.click(screen.getByRole('radio', { name: 'Mèo' }))
    await type('Tên hiển thị', 'Phở Bò')
    await type('Email', 'ban@example.com')
    await type('Mật khẩu', 'matkhau-123')
    await click('Gửi mã xác nhận')
    expect(register).toHaveBeenCalledWith({ displayName: 'Phở Bò', email: 'ban@example.com', password: 'matkhau-123', avatar: '🐱' })
    await userEvent.type(await screen.findByLabelText('Mã 6 số'), '482019')
    expect(verifyEmail).toHaveBeenCalledWith({ pendingId: 'p1', code: '482019' })
    expect(onSignedIn).toHaveBeenCalledWith(me)
  })

  it('bỏ trống: lỗi dưới từng ô, con trỏ về ô lỗi đầu tiên, không gọi server', async () => {
    setup('register')
    await type('Email', 'ban@')
    await click('Gửi mã xác nhận')
    expect(screen.getByLabelText('Tên hiển thị')).toHaveAccessibleDescription(/nhập tên hiển thị/i)
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(/email chưa đúng/i)
    expect(screen.getByLabelText('Mật khẩu')).toHaveAccessibleDescription(/nhập mật khẩu/i)
    expect(screen.getByLabelText('Tên hiển thị')).toHaveFocus()
    expect(register).not.toHaveBeenCalled()
    await type('Tên hiển thị', 'P')
    expect(screen.queryByText(/nhập tên hiển thị/i)).not.toBeInTheDocument() // gõ lại thì hết báo lỗi
    expect(screen.getByText(/email chưa đúng/i)).toBeInTheDocument()
  })

  it('"Đổi email" quay lại form, những gì đã gõ vẫn còn', async () => {
    vi.mocked(register).mockResolvedValue(pending)
    setup('register')
    await type('Tên hiển thị', 'Phở Bò')
    await type('Email', 'ban@example.com')
    await type('Mật khẩu', 'matkhau-123{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Đổi email' }))
    expect(screen.getByLabelText('Tên hiển thị')).toHaveValue('Phở Bò')
    expect(screen.getByLabelText('Email')).toHaveValue('ban@example.com')
  })

  it('server chê ô nào thì lỗi hiện đúng ô đó', async () => {
    vi.mocked(register).mockRejectedValue(new ApiRequestError(400, 'Email chưa đúng', { field: 'email' }))
    setup('register')
    await type('Tên hiển thị', 'Phở Bò')
    await type('Email', 'ban@example.com')
    await type('Mật khẩu', 'matkhau-123{Enter}')
    expect(await screen.findByText('⚠️ Email chưa đúng')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })
})

describe('đăng nhập', () => {
  it('sai mật khẩu: báo chung phía trên nút, giữ nguyên nội dung đã gõ', async () => {
    vi.mocked(login).mockRejectedValue(new ApiRequestError(401, 'Sai email hoặc mật khẩu'))
    const { onSignedIn } = setup('login')
    await type('Email', 'ban@example.com')
    await type('Mật khẩu', 'sai{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sai email hoặc mật khẩu')
    expect(screen.getByLabelText('Mật khẩu')).toHaveValue('sai')
    expect(onSignedIn).not.toHaveBeenCalled()
  })

  it('đang gửi thì khoá nút, bấm thêm không gửi lần hai', async () => {
    vi.mocked(login).mockReturnValue(new Promise(() => {}))
    setup('login')
    await type('Email', 'ban@example.com')
    await type('Mật khẩu', 'matkhau-123{Enter}')
    expect(screen.getByRole('button', { name: 'Đang đăng nhập…' })).toBeDisabled()
    await type('Mật khẩu', '{Enter}')
    expect(login).toHaveBeenCalledTimes(1)
  })

  it('email chưa xác nhận: chuyển sang bước nhập mã', async () => {
    vi.mocked(login).mockResolvedValue({ status: 'verify', pending })
    setup('login')
    await type('Email', 'ban@example.com')
    await type('Mật khẩu', 'matkhau-123{Enter}')
    expect(await screen.findByRole('heading', { name: 'Kiểm tra email' })).toBeInTheDocument()
  })

  it('hiện và ẩn mật khẩu; đúng autocomplete cho trình quản lý mật khẩu', async () => {
    setup('login')
    const input = screen.getByLabelText('Mật khẩu')
    expect(input).toHaveAttribute('autocomplete', 'current-password')
    await click('Hiện mật khẩu')
    expect(input).toHaveAttribute('type', 'text')
    await click('Ẩn mật khẩu')
    expect(input).toHaveAttribute('type', 'password')
  })

  it('có lối chơi khách và lối sang tạo tài khoản', async () => {
    const { onPlayAsGuest } = setup('login')
    await click('Chơi ngay, không cần tài khoản')
    expect(onPlayAsGuest).toHaveBeenCalled()
    await click('Tạo tài khoản')
    expect(screen.getByRole('heading', { name: 'Tạo tài khoản' })).toBeInTheDocument()
  })
})

it('quên mật khẩu: nhập email, rồi mã và mật khẩu mới', async () => {
  vi.mocked(requestPasswordReset).mockResolvedValue(pending)
  vi.mocked(resetPassword).mockResolvedValue({ user: me })
  const { onSignedIn } = setup('login')
  await type('Email', 'ban@example.com')
  await click('Quên mật khẩu?')
  expect(screen.getByLabelText('Email')).toHaveValue('ban@example.com')
  await click('Gửi mã')
  await userEvent.type(await screen.findByLabelText('Mã 6 số'), '482019')
  expect(resetPassword).not.toHaveBeenCalled() // còn thiếu mật khẩu mới, không tự gửi
  await type('Mật khẩu mới', 'mat-khau-moi')
  await click('Đặt lại mật khẩu')
  expect(resetPassword).toHaveBeenCalledWith({ pendingId: 'p1', code: '482019', password: 'mat-khau-moi' })
  expect(onSignedIn).toHaveBeenCalledWith(me)
})
