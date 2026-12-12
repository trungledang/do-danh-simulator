// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me, SavedGame, Scenario } from '../shared/contract'
import App from './App'
import { getCurrentGame, getMe, getScenarios, login, logout, postTurn, startGame } from './lib/api'
import { ApiRequestError } from './lib/apiError'
import { hasChosenGuest, rememberGuest } from './lib/guestChoice'

const scenario: Scenario = {
  id: 's1',
  title: 'Mẹ thấy điểm 3.5 rồi!',
  emoji: '🩴',
  partnerName: 'Mẹ',
  persona: 'p',
  situation: 'Bối cảnh',
  opening: 'Con ra đây.',
}
vi.mock('./lib/api')
const won = {
  reply: 'Thôi được rồi, mẹ tha.',
  delta: 30,
  emotion: 'happy',
  score: 100,
  status: 'won',
  reasons: ['✓ Nhận lỗi cụ thể'],
  secretWish: 'Muốn con gọi điện hỏi han',
} as const
vi.mock('./lib/pacing', () => ({
  REAL_PACING: { seenMs: 0, typingMs: () => 0 },
  sleep: (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
}))

const me: Me = { displayName: 'Phở Bò', avatar: '🍜', email: 'ban@example.com' }
const savedGame: SavedGame = {
  gameId: 'g1',
  scenarioId: 'me-diem-thap',
  difficulty: 'medium',
  score: 49,
  turnsUsed: 1,
  history: [
    { role: 'partner', text: 'Con ra đây.' },
    { role: 'user', text: 'Con xin lỗi' },
    { role: 'partner', text: 'Nói tiếp đi.', reasons: ['✓ Nhận lỗi cụ thể'] },
  ],
}
const newGame: SavedGame = { ...savedGame, scenarioId: 's1', score: 30, turnsUsed: 0, history: [{ role: 'partner', text: 'Con ra đây.' }] }

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  vi.mocked(getScenarios).mockResolvedValue([scenario])
  vi.mocked(getMe).mockResolvedValue({ user: null, accountsEnabled: true })
  vi.mocked(getCurrentGame).mockResolvedValue({ game: null })
  vi.mocked(postTurn).mockResolvedValue({ ...won, reasons: [...won.reasons] })
})

const pickMom = async () => userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
const sayTo = (text: string) => userEvent.type(screen.getByRole('textbox', { name: /tin nhắn/i }), `${text}{Enter}`)

describe('vào game', () => {
  it('lần đầu: màn chào, chọn khách thì chơi luôn và lần sau không hỏi lại', async () => {
    const { unmount } = render(<App />)
    expect(await screen.findByRole('button', { name: 'Tạo tài khoản' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /chơi với tư cách khách/i }))
    expect(screen.getByRole('heading', { name: 'Chọn kịch bản' })).toBeInTheDocument()
    unmount()
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn kịch bản' })).toBeInTheDocument()
  })

  it('/api/me lỗi: vào chơi như khách, không mời đăng nhập', async () => {
    vi.mocked(getMe).mockRejectedValue(new Error('500'))
    render(<App />)
    expect(await screen.findByRole('button', { name: /mẹ thấy điểm/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đăng nhập' })).not.toBeInTheDocument()
  })

  it('server tắt tài khoản: bỏ qua màn chào', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: null, accountsEnabled: false })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn kịch bản' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đăng nhập' })).not.toBeInTheDocument()
  })

  it('đăng nhập từ góc người chơi, rồi đăng xuất về màn chào', async () => {
    rememberGuest()
    vi.mocked(login).mockResolvedValue({ status: 'ok', user: me })
    vi.mocked(logout).mockResolvedValue({ ok: true })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Đăng nhập' }))
    await userEvent.type(screen.getByLabelText('Email'), me.email)
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'matkhau-123{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: /tài khoản của phở bò/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    expect(await screen.findByRole('button', { name: /chơi với tư cách khách/i })).toBeInTheDocument()
    expect(hasChosenGuest()).toBe(false)
  })

  it('đăng xuất lỗi thì vẫn hiện là đang đăng nhập, có báo lỗi', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(logout).mockRejectedValue(new Error('Mất mạng'))
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /tài khoản của phở bò/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Mất mạng')
    expect(screen.getByRole('button', { name: /tài khoản của phở bò/i })).toBeInTheDocument()
  })
})

describe('khách chơi', () => {
  beforeEach(rememberGuest)

  it('khách cũ: mở đầu ở màn chọn kịch bản', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn kịch bản' })).toBeInTheDocument()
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

  it('khách không tạo ván trên server; hết ván được mời tạo tài khoản', async () => {
    render(<App />)
    await pickMom()
    await sayTo('Con xin lỗi mẹ')
    await userEvent.click(await screen.findByRole('button', { name: 'Tạo tài khoản' }))
    expect(screen.getByRole('heading', { name: 'Tạo tài khoản' })).toBeInTheDocument()
    expect(startGame).not.toHaveBeenCalled()
  })
})

describe('đã đăng nhập', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(startGame).mockResolvedValue({ game: newGame })
  })

  it('chơi ván do server giữ: chỉ gửi gameId và tin nhắn, không mời tạo tài khoản', async () => {
    render(<App />)
    await pickMom()
    await screen.findByText('Lượt 0/10')
    await sayTo('Con xin lỗi mẹ')
    await screen.findByRole('heading', { name: /đã tha thứ/i })
    expect(postTurn).toHaveBeenCalledWith({ gameId: 'g1', message: 'Con xin lỗi mẹ' })
    expect(screen.queryByRole('button', { name: 'Tạo tài khoản' })).not.toBeInTheDocument()
  })

  it('có ván dở: bấm Chơi tiếp thì thấy lại điểm, lượt, hội thoại, lý do', async () => {
    vi.mocked(getCurrentGame).mockResolvedValue({ game: savedGame })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Chơi tiếp' }))
    expect(screen.getByText('Lượt 1/10')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /điểm tha thứ/i })).toHaveAttribute('aria-valuenow', '49')
    expect(screen.getByText('Nói tiếp đi.')).toBeInTheDocument()
    expect(screen.getByText(/nhận lỗi cụ thể/i)).toBeInTheDocument()
  })

  it('bắt đầu ván mới khi còn ván dở thì hỏi lại trước', async () => {
    vi.mocked(startGame).mockRejectedValueOnce(new ApiRequestError(409, 'Bạn đang có một ván dở'))
    render(<App />)
    await pickMom()
    await userEvent.click(await screen.findByRole('button', { name: 'Bỏ ván cũ' }))
    expect(await screen.findByText('Lượt 0/10')).toBeInTheDocument()
    expect(startGame).toHaveBeenLastCalledWith(expect.objectContaining({ replaceCurrent: true }))
  })

  it('giữ ván cũ thì không gọi gì thêm', async () => {
    vi.mocked(startGame).mockRejectedValueOnce(new ApiRequestError(409, 'Bạn đang có một ván dở'))
    render(<App />)
    await pickMom()
    await userEvent.click(await screen.findByRole('button', { name: 'Giữ ván cũ' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(startGame).toHaveBeenCalledTimes(1)
  })

  it('phiên hết hạn: đưa về đăng nhập kèm lý do, không âm thầm thành khách', async () => {
    vi.mocked(startGame).mockRejectedValue(new ApiRequestError(401, 'hết hạn'))
    render(<App />)
    await pickMom()
    expect(await screen.findByText(/phiên đăng nhập đã hết hạn/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  })
})
