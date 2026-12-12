// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import type { FinishedGame, Me, StatsResponse } from '../../../shared/contract'
import { SCENARIOS } from '../../../shared/scenarios'
import { computeStats, getEarnedBadges } from '../../../shared/stats'
import { getStats, updateProfile } from '../../lib/api'
import { ApiRequestError } from '../../lib/apiError'
import ProfileScreen from './ProfileScreen'

vi.mock('../../lib/api')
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

function setup() {
  const handlers = { onBack: vi.fn(), onPlay: vi.fn(), onSessionExpired: vi.fn(), onLogout: vi.fn(), onUserChange: vi.fn() }
  render(<ProfileScreen user={me} {...handlers} />)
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
