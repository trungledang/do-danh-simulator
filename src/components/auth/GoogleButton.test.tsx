// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Me } from '../../../shared/contract'
import { loginWithGoogle } from '../../lib/api'
import { ApiRequestError } from '../../lib/apiError'
import { loadGoogleIdentity } from '../../lib/googleIdentity'
import AuthScreen from './AuthScreen'

vi.mock('../../lib/api')
vi.mock('../../lib/googleIdentity')
const me: Me = { displayName: 'Phở Bò', avatar: '🍜', email: 'ban@gmail.com', hasGoogle: false }
const google = { initialize: vi.fn(), renderButton: vi.fn() }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(loadGoogleIdentity).mockResolvedValue(google)
})

async function setup(googleClientId?: string) {
  const onSignedIn = vi.fn()
  await act(async () => {
    render(
      <AuthScreen
        mode="login"
        onModeChange={() => {}}
        isVerifying={false}
        onVerifyStart={() => {}}
        googleClientId={googleClientId}
        onSignedIn={onSignedIn}
        onBack={() => {}}
        onPlayAsGuest={() => {}}
      />,
    )
  })
  return { onSignedIn }
}
const pickGoogleAccount = () => act(async () => google.initialize.mock.calls[0][0].callback({ credential: 'token-google' }))

it('chưa cấu hình Google thì không có nút, không tải gì từ Google', async () => {
  await setup()
  expect(screen.queryByTestId('google-button')).not.toBeInTheDocument()
  expect(loadGoogleIdentity).not.toHaveBeenCalled()
})

it('chọn tài khoản Google xong thì vào game', async () => {
  vi.mocked(loginWithGoogle).mockResolvedValue({ user: me })
  const { onSignedIn } = await setup('client-1')
  expect(google.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'client-1' }))
  expect(google.renderButton).toHaveBeenCalledWith(screen.getByTestId('google-button'), expect.objectContaining({ locale: 'vi' }))
  await pickGoogleAccount()
  expect(loginWithGoogle).toHaveBeenCalledWith({ credential: 'token-google' })
  expect(onSignedIn).toHaveBeenCalledWith(me)
})

it('server từ chối thì hiện lý do, vẫn ở màn đăng nhập', async () => {
  vi.mocked(loginWithGoogle).mockRejectedValue(new ApiRequestError(409, 'Hãy đăng nhập bằng email và mật khẩu'))
  const { onSignedIn } = await setup('client-1')
  await pickGoogleAccount()
  expect(screen.getByRole('alert')).toHaveTextContent('Hãy đăng nhập bằng email')
  expect(onSignedIn).not.toHaveBeenCalled()
})

it('không tải được thư viện Google: nói rõ là vẫn dùng email được', async () => {
  vi.mocked(loadGoogleIdentity).mockRejectedValue(new Error('chặn quảng cáo'))
  await setup('client-1')
  expect(screen.getByText(/vẫn đăng nhập bằng email được/i)).toBeInTheDocument()
})
