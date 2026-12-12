// @vitest-environment jsdom
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FinishedGame, Me, StatsResponse } from '../../../shared/contract'
import { SCENARIOS } from '../../../shared/scenarios'
import { computeStats, getEarnedBadges } from '../../../shared/stats'
import { changePassword, deleteAccount, getStats, updateProfile } from '../../lib/api'
import { loadGoogleIdentity } from '../../lib/googleIdentity'
import { ApiRequestError } from '../../lib/apiError'
import ProfileScreen from './ProfileScreen'

vi.mock('../../lib/api')
vi.mock('../../lib/googleIdentity')
const me: Me = { displayName: 'Phở Bò', avatar: '🍜', email: 'ban@example.com', hasGoogle: false }
const IDS = SCENARIOS.map((s) => s.id)

function statsOf(games: FinishedGame[]): StatsResponse {
  return { stats: computeStats(games, IDS), badges: getEarnedBadges(games, IDS), recentGames: [...games].reverse() }
}
const game = (over: Partial<FinishedGame> = {}): FinishedGame => ({
  scenarioId: 'me-diem-thap',
  difficulty: 'medium',
  status: 'won',
  score: 100,
  turnsUsed: 4,
  hintsUsed: 1,
  hasGuessedWish: false,
  endedAt: Date.now(),
  ...over,
})

beforeEach(() => vi.resetAllMocks())

function setup(user = me) {
  const handlers = { onBack: vi.fn(), onPlay: vi.fn(), onSessionExpired: vi.fn(), onLogout: vi.fn(), onUserChange: vi.fn(), onDeleted: vi.fn() }
  render(<ProfileScreen user={user} googleClientId="client-1" {...handlers} />)
  return handlers
}
const region = (name: string) => screen.findByRole('region', { name })

it('có ván: thống kê, nhân vật đã dỗ được, huy hiệu, ván gần đây', async () => {
  vi.mocked(getStats).mockResolvedValue(
    statsOf([game(), game({ status: 'lost', score: 0, turnsUsed: 3, scenarioId: SCENARIOS[0].id, endedAt: Date.now() + 1 })]),
  )
  setup()
  expect(await screen.findByText('50%')).toBeInTheDocument()
  expect(within(await region('Người chơi')).getByText('Thánh dỗ 👑')).toBeInTheDocument()
  const characters = within(await region('Đã dỗ được ai')).getAllByRole('listitem')
  expect(characters).toHaveLength(SCENARIOS.length)
  expect(characters.filter((li) => li.textContent?.includes('Chưa dỗ được'))).toHaveLength(SCENARIOS.length - 1)
  const badges = await region('Huy hiệu')
  expect(badges).toHaveTextContent('Đạt 2/6')
  expect(badges).toHaveTextContent('Thắng mà không hỏi Quân sư') // chưa đạt thì có cách đạt
  const recent = within(await region('Ván gần đây')).getAllByRole('listitem')
  expect(recent[0]).toHaveTextContent('Bị block')
  expect(recent[1]).toHaveTextContent('Được tha')
  expect(recent[1]).toHaveTextContent('4 lượt, mức vừa, hôm nay')
})

it('chưa có ván: mời chơi, không hiện số 0 hay chia cho 0', async () => {
  vi.mocked(getStats).mockResolvedValue(statsOf([]))
  const { onPlay } = setup()
  await userEvent.click(await screen.findByRole('button', { name: 'Chọn người để dỗ' }))
  expect(onPlay).toHaveBeenCalled()
  expect(screen.queryByText(/NaN/)).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Ván gần đây' })).not.toBeInTheDocument()
})

it('tải lỗi: có nút Thử lại, vẫn đăng xuất được', async () => {
  vi.mocked(getStats).mockRejectedValueOnce(new Error('Mất mạng')).mockResolvedValueOnce(statsOf([game()]))
  const { onLogout } = setup()
  expect(screen.getByRole('status', { name: /đang tải/i })).toBeInTheDocument()
  expect(await screen.findByRole('alert')).toHaveTextContent('Mất mạng')
  await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
  expect(onLogout).toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('100%')).toBeInTheDocument()
})

it('phiên hết hạn: báo cho App, không hiện lỗi chung chung', async () => {
  vi.mocked(getStats).mockRejectedValue(new ApiRequestError(401, 'hết hạn'))
  const { onSessionExpired } = setup()
  await vi.waitFor(() => expect(onSessionExpired).toHaveBeenCalled())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('sửa tên và avatar: tên trống thì báo ngay, lưu xong thì đóng và cập nhật', async () => {
  vi.mocked(getStats).mockResolvedValue(statsOf([game()]))
  const updated: Me = { ...me, displayName: 'Mèo Lười', avatar: '🐱' }
  vi.mocked(updateProfile).mockResolvedValue({ user: updated })
  const { onUserChange } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Sửa hồ sơ' }))
  const name = screen.getByLabelText('Tên hiển thị')
  expect(name).toHaveValue('Phở Bò')
  await userEvent.clear(name)
  await userEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  expect(name).toHaveAccessibleDescription(/nhập tên hiển thị/i)
  expect(updateProfile).not.toHaveBeenCalled()
  await userEvent.type(name, 'Mèo Lười')
  await userEvent.click(screen.getByRole('radio', { name: 'Mèo' }))
  await userEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  expect(updateProfile).toHaveBeenCalledWith({ displayName: 'Mèo Lười', avatar: '🐱' })
  await vi.waitFor(() => expect(onUserChange).toHaveBeenCalledWith(updated))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

describe('tài khoản', () => {
  beforeEach(() => vi.mocked(getStats).mockResolvedValue(statsOf([game()])))
  const open = (name: string) => userEvent.click(screen.getByRole('button', { name }))
  const submit = (name: string) => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }))

  it('đổi mật khẩu: sai mật khẩu cũ thì lỗi đúng ô, đúng thì đóng và báo', async () => {
    vi.mocked(changePassword)
      .mockRejectedValueOnce(new ApiRequestError(400, 'Mật khẩu hiện tại chưa đúng', { field: 'currentPassword' }))
      .mockResolvedValueOnce({ ok: true })
    setup()
    await open('Đổi mật khẩu')
    await userEvent.type(screen.getByLabelText('Mật khẩu mới'), 'ngan')
    await submit('Đổi mật khẩu')
    expect(changePassword).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Mật khẩu mới'), '-dai-hon-nhieu')
    await userEvent.type(screen.getByLabelText('Mật khẩu hiện tại'), 'matkhau-123')
    await submit('Đổi mật khẩu')
    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveAccessibleDescription(/chưa đúng/i)
    await submit('Đổi mật khẩu')
    expect(changePassword).toHaveBeenLastCalledWith({ currentPassword: 'matkhau-123', password: 'ngan-dai-hon-nhieu' })
    expect(await screen.findByText(/đã đổi mật khẩu/i)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('xoá tài khoản: phải nhập mật khẩu; "Giữ tài khoản" thì không gọi gì', async () => {
    vi.mocked(deleteAccount).mockResolvedValue({ ok: true })
    const { onDeleted } = setup()
    await open('Xoá tài khoản')
    await submit('Xoá vĩnh viễn')
    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveAccessibleDescription(/nhập mật khẩu hiện tại/i)
    await submit('Giữ tài khoản')
    expect(deleteAccount).not.toHaveBeenCalled()
    await open('Xoá tài khoản')
    await userEvent.type(screen.getByLabelText('Mật khẩu hiện tại'), 'matkhau-123')
    await submit('Xoá vĩnh viễn')
    expect(deleteAccount).toHaveBeenCalledWith({ currentPassword: 'matkhau-123' })
    expect(onDeleted).toHaveBeenCalled()
  })

  it('tài khoản đã nối Google: xác nhận bằng Google, không cần mật khẩu.', async () => {
    vi.mocked(deleteAccount).mockResolvedValue({ ok: true })
    const google = { initialize: vi.fn(), renderButton: vi.fn() }
    vi.mocked(loadGoogleIdentity).mockResolvedValue(google)
    const { onDeleted } = setup({ ...me, hasGoogle: true })
    await open('Xoá tài khoản')
    await vi.waitFor(() => expect(google.initialize).toHaveBeenCalled())
    await act(async () => google.initialize.mock.calls[0][0].callback({ credential: 'token-google' }))
    expect(deleteAccount).toHaveBeenCalledWith({ googleCredential: 'token-google' })
    expect(onDeleted).toHaveBeenCalled()
  })

  it('chưa nối Google thì không có nút Google', async () => {
    setup()
    await open('Xoá tài khoản')
    expect(screen.queryByTestId('google-button')).not.toBeInTheDocument()
  })
})
