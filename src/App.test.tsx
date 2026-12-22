// @vitest-environment jsdom
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me, RehearsalState, SavedGame, Scenario } from '../shared/contract'
import { PLAYBOOK } from '../shared/playbook'
import { DEFAULT_SETTINGS } from '../shared/settings'
import { computeStats } from '../shared/stats'
import App from './App'
import { getCurrentGame, getMe, getScenarios, getSettings, getStats, login, logout, postTurn, register, saveSettings, startGame } from './lib/api'
import { ApiRequestError } from './lib/apiError'
import { hasChosenGuest, rememberGuest } from './lib/guestChoice'
import { privacyVault } from './lib/privacyVault'
import { listNotes } from './lib/labApi'
import { draftDossier, getRehearsalTree, listDossiers, postRehearsalTurn, startRehearsal } from './lib/rehearsalApi'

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
vi.mock('./lib/rehearsalApi')
vi.mock('./lib/labApi')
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
  FAST_PACING: { seenMs: 0, typingMs: () => 0 },
  sleep: (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
}))

const me: Me = { displayName: 'Phở Bò', avatar: '🍜', email: 'ban@example.com', hasGoogle: false }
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

beforeEach(async () => {
  vi.resetAllMocks()
  localStorage.clear()
  await privacyVault.clear()
  history.replaceState(null, '', '/')
  vi.mocked(getScenarios).mockResolvedValue([scenario])
  vi.mocked(getMe).mockResolvedValue({ user: null, accountsEnabled: true })
  vi.mocked(getCurrentGame).mockResolvedValue({ game: null })
  vi.mocked(getStats).mockResolvedValue({ stats: computeStats([], []), badges: [], recentGames: [] })
  vi.mocked(getSettings).mockResolvedValue({ settings: DEFAULT_SETTINGS })
  vi.mocked(saveSettings).mockResolvedValue({ settings: DEFAULT_SETTINGS })
  vi.mocked(postTurn).mockResolvedValue({ ...won, reasons: [...won.reasons] })
})

const pickMom = async () => {
  await openOptions()
  await userEvent.click(await screen.findByRole('checkbox', { name: /10 lượt|10 turns/i }))
  await userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
}
const sayTo = (text: string) => userEvent.type(screen.getByRole('textbox', { name: /tin nhắn/i }), `${text}{Enter}`)

/** R3 (F76): độ khó, ngôn ngữ, kênh và ván cổ điển nằm trong nút "Tuỳ chọn", mặc định gập. Đang mở thì thôi. */
async function openOptions() {
  const button = await screen.findByRole('button', { name: /^(tuỳ chọn|options) /i })
  if (button.getAttribute('aria-expanded') === 'false') await userEvent.click(button)
}

describe('vào game', () => {
  it('lần đầu: màn chào, chọn khách thì chơi luôn và lần sau không hỏi lại', async () => {
    const { unmount } = render(<App />)
    expect(await screen.findByRole('button', { name: 'Tạo tài khoản' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /chơi ngay/i }))
    expect(screen.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
    unmount()
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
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
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đăng nhập' })).not.toBeInTheDocument()
  })

  it('bản dùng thử công khai (F79): báo riêng tư một lần, bấm hiểu rồi thì lần sau không hiện', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: null, accountsEnabled: false, publicDemo: true })
    const { unmount } = render(<App />)
    expect(await screen.findByRole('dialog', { name: 'Trước khi dùng thử' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mình hiểu, vào dùng thử' }))
    expect(screen.queryByRole('dialog', { name: 'Trước khi dùng thử' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
    unmount()
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Trước khi dùng thử' })).not.toBeInTheDocument()
  })

  it('chạy bình thường (không publicDemo): không có lời báo dùng thử', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: null, accountsEnabled: false })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Trước khi dùng thử' })).not.toBeInTheDocument()
  })

  it('đăng nhập từ góc người chơi, rồi đăng xuất về màn chào', async () => {
    rememberGuest()
    vi.mocked(login).mockResolvedValue({ status: 'ok', user: me })
    vi.mocked(logout).mockResolvedValue({ ok: true })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Đăng nhập' }))
    await userEvent.type(screen.getByLabelText('Email'), me.email)
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'matkhau-123{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Hồ sơ của Phở Bò' }))
    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    expect(await screen.findByRole('button', { name: /chơi ngay/i })).toBeInTheDocument()
    expect(hasChosenGuest()).toBe(false)
  })

  it('đăng xuất lỗi thì vẫn hiện là đang đăng nhập, có báo lỗi', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(logout).mockRejectedValue(new Error('Mất mạng'))
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hồ sơ của Phở Bò' }))
    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Mất mạng')
    expect(screen.getByRole('heading', { name: 'Hồ sơ' })).toBeInTheDocument()
  })
})

describe('khách chơi', () => {
  beforeEach(rememberGuest)

  it('khách cũ: mở đầu ở màn chọn kịch bản', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
  })

  it('chọn kịch bản thì sang màn chat, bấm quay lại thì về màn chọn', async () => {
    render(<App />)
    await pickMom()
    expect(screen.getByRole('heading', { name: /mẹ/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /quay lại/i }))
    expect(await screen.findByRole('heading', { name: /dỗ dành simulator/i })).toBeInTheDocument()
  })

  it('thắng thì sang màn kết quả; Chơi lại bắt đầu ván mới cùng kịch bản', async () => {
    render(<App />)
    await pickMom()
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

describe('địa chỉ trang và nút Back của trình duyệt', () => {
  const goBrowser = (delta: 1 | -1) =>
    act(async () => {
      const arrived = new Promise((r) => window.addEventListener('popstate', r, { once: true }))
      history.go(delta)
      await arrived
    })
  const pickTitle = () => screen.findByRole('heading', { name: 'Chọn người để dỗ' })

  it('địa chỉ đổi theo màn; Back và Forward đi đúng màn', async () => {
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Đăng nhập' }))
    expect(location.pathname).toBe('/login')
    await userEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
    expect(location.pathname).toBe('/forgot-password')
    await goBrowser(-1)
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
    await goBrowser(-1)
    expect(await screen.findByRole('button', { name: /chơi ngay/i })).toBeInTheDocument()
    expect(location.pathname).toBe('/welcome')
    await goBrowser(1)
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  })

  it('mở thẳng /register thì vào form tạo tài khoản; đã đăng nhập thì về màn chọn', async () => {
    history.replaceState(null, '', '/register')
    const { unmount } = render(<App />)
    expect(await screen.findByRole('heading', { name: 'Tạo tài khoản' })).toBeInTheDocument()
    unmount()
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    history.replaceState(null, '', '/register')
    render(<App />)
    expect(await pickTitle()).toBeInTheDocument()
    expect(location.pathname).toBe('/')
  })

  it('Back ở bước nhập mã thì về form, email đã gõ vẫn còn', async () => {
    vi.mocked(register).mockResolvedValue({ pendingId: 'p1', email: me.email, resendAfterSeconds: 60 })
    history.replaceState(null, '', '/register')
    render(<App />)
    await userEvent.type(await screen.findByLabelText('Tên hiển thị'), 'Phở Bò')
    await userEvent.type(screen.getByLabelText('Email'), me.email)
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'matkhau-123{Enter}')
    expect(await screen.findByRole('heading', { name: 'Kiểm tra email' })).toBeInTheDocument()
    expect(location.pathname).toBe('/verify')
    await goBrowser(-1)
    expect(await screen.findByLabelText('Email')).toHaveValue(me.email)
  })

  it('khách đã nhắn mà bấm Back: hỏi lại, chọn chơi tiếp thì ván còn nguyên, chọn bỏ thì về màn chọn', async () => {
    rememberGuest()
    vi.mocked(postTurn).mockResolvedValue({ ...won, status: 'playing', score: 49, reasons: [] })
    render(<App />)
    await pickMom()
    expect(location.pathname).toBe('/play/s1')
    await sayTo('Con xin lỗi mẹ')
    await screen.findByText('Lượt 1/10')
    await goBrowser(-1)
    await userEvent.click(await screen.findByRole('button', { name: 'Chơi tiếp' }))
    expect(screen.getByText('Lượt 1/10')).toBeInTheDocument()
    expect(location.pathname).toBe('/play/s1')
    await userEvent.click(screen.getByRole('button', { name: /quay lại/i }))
    await userEvent.click(await screen.findByRole('button', { name: 'Bỏ ván' }))
    expect(await pickTitle()).toBeInTheDocument()
    expect(location.pathname).toBe('/')
  })

  it('đã đăng nhập, tải lại trang giữa ván: vào thẳng ván đó', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(getCurrentGame).mockResolvedValue({ game: savedGame })
    history.replaceState(null, '', '/play/me-diem-thap')
    render(<App />)
    expect(await screen.findByText('Lượt 1/10')).toBeInTheDocument()
  })

  it('khách tải lại trang giữa ván, hoặc mở địa chỉ lạ: về màn chọn', async () => {
    rememberGuest()
    for (const path of ['/play/me-diem-thap', '/result', '/khong-co']) {
      history.replaceState(null, '', path)
      const { unmount } = render(<App />)
      expect(await pickTitle()).toBeInTheDocument()
      expect(location.pathname).toBe('/')
      unmount()
    }
  })

  it('xem kết quả rồi bấm Back thì về màn chọn, không về ván đã xong', async () => {
    rememberGuest()
    render(<App />)
    await pickMom()
    await sayTo('Con xin lỗi mẹ')
    await screen.findByRole('heading', { name: /đã tha thứ/i })
    expect(location.pathname).toBe('/result')
    await goBrowser(-1)
    expect(await pickTitle()).toBeInTheDocument()
  })
})

describe('cài đặt', () => {
  const openSettings = async () => userEvent.click(await screen.findByRole('button', { name: 'Cài đặt' }))

  it('khách: đổi là áp dụng ngay, tải lại trang vẫn giữ, không gọi server', async () => {
    rememberGuest()
    const { unmount } = render(<App />)
    await openSettings()
    await userEvent.click(screen.getByRole('radio', { name: 'Lớn' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Khó' }))
    expect(document.documentElement).toHaveAttribute('data-text-size', 'large')
    await userEvent.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
    await openOptions()
    expect(screen.getByRole('radio', { name: 'Khó' })).toHaveAttribute('aria-checked', 'true') // hàng độ khó ở màn chọn
    unmount()
    render(<App />)
    await openSettings()
    expect(screen.getByRole('radio', { name: 'Lớn' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Đặt lại mặc định' }))
    expect(screen.getByRole('radio', { name: 'Vừa', checked: true })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('data-text-size', 'normal')
    expect(saveSettings).not.toHaveBeenCalled()
  })

  it('tắt âm thì khoá thanh âm lượng; máy tính không có mục Rung', async () => {
    rememberGuest()
    render(<App />)
    await openSettings()
    expect(screen.getByRole('slider', { name: 'Âm lượng' })).toHaveValue('60')
    await userEvent.click(screen.getByRole('switch', { name: 'Âm thanh hiệu ứng' }))
    expect(screen.getByRole('slider', { name: 'Âm lượng' })).toBeDisabled()
    expect(screen.queryByRole('switch', { name: 'Rung' })).not.toBeInTheDocument()
  })

  it('mở giữa ván không mất ván', async () => {
    rememberGuest()
    vi.mocked(postTurn).mockResolvedValue({ ...won, status: 'playing', score: 49, reasons: [] })
    render(<App />)
    await pickMom()
    await sayTo('Con xin lỗi mẹ')
    await screen.findByText('Lượt 1/10')
    await openSettings()
    await userEvent.click(screen.getByRole('radio', { name: 'Nhanh' }))
    await userEvent.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Lượt 1/10')).toBeInTheDocument()
  })

  it('đăng nhập: cài đặt của tài khoản thắng cài đặt trên máy', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(getSettings).mockResolvedValue({ settings: { ...DEFAULT_SETTINGS, textSize: 'large' } })
    render(<App />)
    await vi.waitFor(() => expect(document.documentElement).toHaveAttribute('data-text-size', 'large'))
    expect(saveSettings).not.toHaveBeenCalled()
  })

  it('tài khoản mới: lấy cài đặt đang có trên máy', async () => {
    localStorage.setItem('do-danh:settings', JSON.stringify({ textSize: 'large', volume: 'hỏng' }))
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(getSettings).mockResolvedValue({ settings: null })
    render(<App />)
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, textSize: 'large' }))
  })

  it('mất mạng: vẫn đổi được, nói rõ là chưa lưu lên tài khoản', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(saveSettings).mockRejectedValue(new Error('mất mạng'))
    render(<App />)
    await screen.findByRole('button', { name: 'Hồ sơ của Phở Bò' })
    await openSettings()
    await userEvent.click(screen.getByRole('radio', { name: 'Lớn' }))
    expect(document.documentElement).toHaveAttribute('data-text-size', 'large')
    expect(await screen.findByText(/chưa lưu được lên tài khoản/i)).toBeInTheDocument()
  })
})

describe('cài đặt W4: giao diện, kiểu chat, ngôn ngữ, cách tập mặc định', () => {
  const openSettings = async () => userEvent.click(await screen.findByRole('button', { name: 'Cài đặt' }))
  const dialog = () => within(screen.getByRole('dialog', { name: 'Cài đặt' }))

  it('khách chọn Tối và Gọn kiểu Zalo: áp ngay lên <html>, lưu trên máy, tải lại vẫn giữ', async () => {
    rememberGuest()
    const { unmount } = render(<App />)
    await openSettings()
    await userEvent.click(dialog().getByRole('radio', { name: 'Tối' }))
    await userEvent.click(dialog().getByRole('radio', { name: 'Gọn kiểu Zalo' }))
    await userEvent.click(dialog().getByRole('radio', { name: '7 ngày' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(document.documentElement).toHaveAttribute('data-chat-style', 'zalo')
    expect(JSON.parse(localStorage.getItem('do-danh:settings') ?? '{}')).toMatchObject({ theme: 'dark', chatStyle: 'zalo', localTtlHours: 168 })
    unmount()
    document.documentElement.dataset.theme = 'light'
    render(<App />)
    await vi.waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'dark'))
    await openSettings()
    expect(dialog().getByRole('radio', { name: 'Tối' })).toBeChecked()
    expect(dialog().getByRole('radio', { name: '7 ngày' })).toBeChecked()
  })

  it('nút chọn dùng được bằng bàn phím (radio thật, phím mũi tên)', async () => {
    rememberGuest()
    render(<App />)
    await openSettings()
    dialog().getByRole('radio', { name: 'Sáng' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(dialog().getByRole('radio', { name: 'Tối' })).toBeChecked()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  })

  it('ngôn ngữ giao diện English: nhãn mới trong cài đặt đổi sang tiếng Anh ngay', async () => {
    rememberGuest()
    render(<App />)
    await openSettings()
    await userEvent.click(dialog().getByRole('radio', { name: 'English' }))
    // F67: đổi xong thì cả tên hộp cài đặt cũng sang tiếng Anh
    const settings = within(screen.getByRole('dialog', { name: 'Settings' }))
    expect(settings.getByRole('group', { name: 'Light / dark' })).toBeInTheDocument()
    expect(settings.getByRole('radio', { name: 'Free practice' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('cách tập mặc định Tự do: tạo nhanh chọn sẵn Tự do, bắt đầu tập gửi mode unlimited', async () => {
    rememberGuest()
    localStorage.setItem('do-danh:settings', JSON.stringify({ ...DEFAULT_SETTINGS, defaultMode: 'unlimited' }))
    vi.mocked(draftDossier).mockResolvedValue({ draft: { name: 'Lan', likes: [], dislikes: [], commStyle: 'mixed', reasonDifficulty: 'medium', hideSecretWish: false, chatLang: 'vi' }, opening: 'Có gì thì nói đi.' })
    vi.mocked(startRehearsal).mockReturnValue(new Promise(() => {}))
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /tạo nhanh 1 câu/i }))
    await userEvent.type(screen.getByLabelText('Bạn muốn tập nói chuyện với ai?'), 'Lan, giận vì mình trả lời muộn')
    await userEvent.click(screen.getByRole('button', { name: 'Tạo nhân vật' }))
    expect(await screen.findByRole('radio', { name: 'Tự do' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu tập' }))
    expect(startRehearsal).toHaveBeenCalledWith(expect.objectContaining({ mode: 'unlimited' }))
  })

  it('kênh email ở màn kịch bản cũng dùng cách tập mặc định', async () => {
    rememberGuest()
    localStorage.setItem('do-danh:settings', JSON.stringify({ ...DEFAULT_SETTINGS, defaultMode: 'unlimited' }))
    vi.mocked(startRehearsal).mockReturnValue(new Promise(() => {}))
    render(<App />)
    await openOptions()
    await userEvent.click(await screen.findByText('Email'))
    await userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
    expect(startRehearsal).toHaveBeenCalledWith(expect.objectContaining({ mode: 'unlimited', channel: 'email' }))
  })
})

describe('kho riêng tư trên máy (F65)', () => {
  it('có phiên tập lưu trên máy: màn chọn có hàng "Lịch sử luyện tập trên máy này", mở ra đọc được', async () => {
    rememberGuest()
    await privacyVault.save({ id: 'a', partnerName: 'Lan', channel: 'chat', chatLang: 'vi', mode: 'ranked', status: 'playing', score: 35, opening: 'Có gì thì nói đi.', turns: [] })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /lịch sử luyện tập trên máy này.*1 phiên.*tự xoá sau 24 giờ/i }))
    expect(screen.getByRole('dialog', { name: 'Lịch sử luyện tập trên máy này' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /lan/i })).toBeInTheDocument()
  })

  it('Panic Clear từ cài đặt: hỏi một lần, xoá kho và mọi khoá do-danh:, về màn chào, báo đã xoá', async () => {
    rememberGuest()
    localStorage.setItem('do-danh:settings', JSON.stringify({ ...DEFAULT_SETTINGS, theme: 'dark' }))
    localStorage.setItem('do-danh:tutorial-seen', '1')
    localStorage.setItem('trang-khac', 'giữ')
    await privacyVault.save({ id: 'a', partnerName: 'Lan', channel: 'chat', chatLang: 'vi', mode: 'ranked', status: 'playing', score: 35, opening: '', turns: [] })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Cài đặt' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xoá sạch dữ liệu trên máy này' }))
    const confirm = screen.getByRole('dialog', { name: 'Xoá sạch dữ liệu trên máy này?' })
    expect(confirm).toHaveTextContent(/tài khoản và phiên đã lưu trên server không bị đụng tới/i)
    await userEvent.click(within(confirm).getByRole('button', { name: 'Xoá sạch' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Đã xoá sạch dữ liệu luyện tập trên máy này.')
    expect(Object.keys(localStorage).filter((k) => k.startsWith('do-danh:'))).toEqual([])
    expect(localStorage.getItem('trang-khac')).toBe('giữ')
    expect(await privacyVault.list()).toEqual([])
    expect(screen.getByRole('button', { name: 'Tạo tài khoản' })).toBeInTheDocument() // màn chào
    expect(document.documentElement).not.toHaveAttribute('data-theme', 'dark') // cài đặt về mặc định
    expect(logout).not.toHaveBeenCalled()
  })

  it('Panic Clear từ màn tập: ⚙️ rồi Xoá sạch (2 lần chạm), "Giữ lại" thì không xoá gì', async () => {
    rememberGuest()
    vi.mocked(draftDossier).mockResolvedValue({ draft: { name: 'Lan', likes: [], dislikes: [], commStyle: 'mixed', reasonDifficulty: 'medium', hideSecretWish: false, chatLang: 'vi' }, opening: 'Có gì thì nói đi.' })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /tạo nhanh 1 câu/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xoá sạch dữ liệu trên máy này' }))
    await userEvent.click(screen.getByRole('button', { name: 'Giữ lại' }))
    expect(localStorage.getItem('do-danh:guest')).toBe('1')
    expect(screen.getByRole('heading', { name: 'Tạo nhanh bằng một câu' })).toBeInTheDocument()
  })

  it('kho trống thì không có hàng lịch sử (không có nút rỗng)', async () => {
    rememberGuest()
    render(<App />)
    await screen.findByRole('heading', { name: 'Tập với người thật' })
    expect(screen.queryByRole('button', { name: /lịch sử luyện tập/i })).not.toBeInTheDocument()
  })
})

describe('hướng dẫn ván đầu', () => {
  const guide = () => screen.queryByRole('region', { name: 'Hướng dẫn' })
  beforeEach(rememberGuest)

  it('đi hết 3 bước; ván sau không hiện lại; xem lại được từ cài đặt', async () => {
    const { unmount } = render(<App />)
    await pickMom()
    expect(guide()).toHaveTextContent('Bước 1/3')
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp theo' }))
    expect(guide()).toHaveTextContent('vì sao được hay mất điểm')
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp theo' }))
    expect(guide()).toHaveTextContent('Quân sư')
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu dỗ' }))
    expect(guide()).not.toBeInTheDocument()
    unmount()
    history.replaceState(null, '', '/')
    render(<App />)
    await pickMom()
    expect(guide()).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xem lại hướng dẫn' }))
    expect(guide()).toHaveTextContent('Bước 1/3')
  })

  it('bỏ qua, hoặc cứ nhắn luôn, thì hướng dẫn tự đóng', async () => {
    const { unmount } = render(<App />)
    await pickMom()
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ qua' }))
    expect(guide()).not.toBeInTheDocument()
    unmount()
    localStorage.removeItem('do-danh:tutorial-seen')
    history.replaceState(null, '', '/')
    vi.mocked(postTurn).mockReturnValue(new Promise(() => {}))
    render(<App />)
    await pickMom()
    await sayTo('Con xin lỗi mẹ')
    expect(guide()).not.toBeInTheDocument()
  })
})

describe('phòng tập với người thật (v3.0 W2)', () => {
  const goBrowser = (delta: 1 | -1) =>
    act(async () => {
      const arrived = new Promise((r) => window.addEventListener('popstate', r, { once: true }))
      history.go(delta)
      await arrived
    })
  const saved: RehearsalState = {
    sessionId: 's1',
    scenarioId: 'dossier',
    dossierId: 'd1',
    partnerName: 'Lan',
    avatar: '🌸',
    chatLang: 'vi',
    mode: 'ranked',
    goalType: 'apology',
    channel: 'chat',
    difficulty: 'medium',
    score: 30,
    emotion: 'angry',
    patience: 10,
    patienceMax: 12,
    turnIndex: 0,
    status: 'playing',
    isEphemeral: false,
    opening: 'Có gì thì nói đi.',
  }

  it('khách: màn chọn có "Tập với người thật" (không có người quen), mở tạo nhanh có địa chỉ riêng, Back về màn chọn', async () => {
    rememberGuest()
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Tập với người thật' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /người quen của bạn/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /tạo nhanh 1 câu/i }))
    expect(location.pathname).toBe('/practice/quick')
    expect(screen.getByRole('heading', { name: 'Tạo nhanh bằng một câu' })).toBeInTheDocument()
    await goBrowser(-1)
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /nhập ảnh chụp chat/i }))
    expect(location.pathname).toBe('/practice/import')
  })

  it('đã đăng nhập: người quen → tập với Lan → địa chỉ có id phiên; Back về danh sách', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(listDossiers).mockResolvedValue({
      dossiers: [{ id: 'd1', name: 'Lan', likes: [], dislikes: [], commStyle: 'mixed', reasonDifficulty: 'medium', hideSecretWish: false, chatLang: 'vi', hasSecretWish: false, createdAt: 1, updatedAt: 1 }],
    })
    vi.mocked(startRehearsal).mockResolvedValue(saved)
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /người quen của bạn/i }))
    expect(location.pathname).toBe('/people')
    await userEvent.click(await screen.findByRole('button', { name: 'Tập với Lan' }))
    expect(await screen.findByText('Có gì thì nói đi.')).toBeInTheDocument()
    expect(location.pathname).toBe('/practice/session/s1')
    await goBrowser(-1)
    expect(await screen.findByRole('heading', { name: 'Người quen của bạn' })).toBeInTheDocument()
  })

  it('khách chọn kênh email ở màn kịch bản: mở phòng tập viết thư với kịch bản đó', async () => {
    rememberGuest()
    vi.mocked(startRehearsal).mockResolvedValue({ ...saved, sessionId: undefined, token: 't0', memory: [], isEphemeral: true, channel: 'email', patience: 3, patienceMax: 3, scenarioId: 's1', partnerName: 'Mẹ', opening: 'Con ra đây.' })
    render(<App />)
    await openOptions()
    await userEvent.click(await screen.findByText('Email'))
    await userEvent.click(await screen.findByRole('button', { name: /mẹ thấy điểm/i }))
    expect(startRehearsal).toHaveBeenCalledWith({ scenarioId: 's1', difficulty: 'medium', mode: 'ranked', channel: 'email' })
    expect(await screen.findByRole('article', { name: 'Thư của Mẹ: Thư mở đầu' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nội dung thư')).toBeInTheDocument()
    expect(location.pathname).toBe('/practice/session')
    expect(startGame).not.toHaveBeenCalled()
  })

  it('khách mở "Kiểm tra tin trước khi gửi": có địa chỉ riêng, tải lại trang vẫn mở đúng màn, Back về màn chọn', async () => {
    rememberGuest()
    const { unmount } = render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /kiểm tra tin nháp/i }))
    expect(location.pathname).toBe('/practice/presend')
    expect(screen.getByRole('heading', { name: 'Kiểm tra tin trước khi gửi' })).toBeInTheDocument()
    unmount()
    render(<App />)
    expect(await screen.findByLabelText('Tin bạn định gửi')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Quay lại chọn kịch bản' }))
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
  })

  it('tải lại phiên có lưu: đọc nhánh đang chọn từ server', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(getRehearsalTree).mockResolvedValue({
      state: { ...saved, turnIndex: 1, opening: undefined },
      nodes: [
        { id: 'o', parentId: null, role: 'partner', turnIndex: 0, text: 'Có gì thì nói đi.', delta: 0, score: 30, patience: 10, reasonCodes: [] },
        { id: 'u1', parentId: 'o', role: 'user', turnIndex: 1, text: 'Mình xin lỗi', delta: 0, score: 49, patience: 10, reasonCodes: [] },
        { id: 'p1', parentId: 'u1', role: 'partner', turnIndex: 1, text: 'Thôi được.', delta: 19, score: 49, patience: 10, reasonCodes: [] },
      ],
      activeNodeId: 'p1',
    })
    history.replaceState(null, '', '/practice/session/s1')
    render(<App />)
    expect(await screen.findByText('Thôi được.')).toBeInTheDocument()
    expect(screen.getByText('Mình xin lỗi')).toBeInTheDocument()
    expect(getRehearsalTree).toHaveBeenCalledWith('s1')
  })

  it('phiên không lưu đã có lượt: rời màn thì hỏi lại', async () => {
    rememberGuest()
    vi.mocked(startRehearsal).mockResolvedValue({ ...saved, sessionId: undefined, token: 't0', memory: [], isEphemeral: true })
    vi.mocked(postRehearsalTurn).mockResolvedValue({ ...saved, sessionId: undefined, token: 't1', memory: [], isEphemeral: true, reply: 'Ừ.', bubbles: [], delta: 5, score: 35, turnIndex: 1, reasonCodes: [] })
    vi.mocked(draftDossier).mockResolvedValue({ draft: { name: 'Lan', likes: [], dislikes: [], commStyle: 'mixed', reasonDifficulty: 'medium', hideSecretWish: false, chatLang: 'vi' }, opening: 'Có gì thì nói đi.' })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /tạo nhanh 1 câu/i }))
    await userEvent.type(screen.getByLabelText('Bạn muốn tập nói chuyện với ai?'), 'Lan, giận vì mình trả lời muộn')
    await userEvent.click(screen.getByRole('button', { name: 'Tạo nhân vật' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Bắt đầu tập' }))
    expect(location.pathname).toBe('/practice/session')
    await sayTo('Mình xin lỗi')
    expect(await screen.findByText('Ừ.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Rời phòng tập' }))
    expect(screen.getByRole('dialog', { name: 'Bỏ phiên tập này?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ phiên tập' }))
    expect(await screen.findByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
  })
})

describe('ngôn ngữ cuộc nhắn ở màn kịch bản (W5, F40)', () => {
  const enScenario: Scenario = { ...scenario, title: 'Mum saw the 3.5!', partnerName: 'Mum', opening: 'Come here.', chatLang: 'en' }
  const enState: RehearsalState = {
    sessionId: 'r1',
    scenarioId: 's1',
    partnerName: 'Mum',
    avatar: '🩴',
    chatLang: 'en',
    mode: 'ranked',
    goalType: 'apology',
    channel: 'chat',
    difficulty: 'medium',
    score: 30,
    emotion: 'angry',
    patience: 10,
    patienceMax: 12,
    turnIndex: 0,
    status: 'playing',
    isEphemeral: false,
    opening: 'Come here.',
  }
  const langGroup = () => within(screen.getByRole('group', { name: /ngôn ngữ cuộc nhắn|conversation language/i }))
  const goBrowser = (delta: 1 | -1) =>
    act(async () => {
      const arrived = new Promise((r) => window.addEventListener('popstate', r, { once: true }))
      history.go(delta)
      await arrived
    })

  beforeEach(() => {
    vi.mocked(getScenarios).mockImplementation(async (lang) => (lang === 'en' ? [enScenario] : [scenario]))
  })

  it('giao diện tiếng Việt, chọn "Tiếng Anh": danh sách tiếng Anh, kênh tin nhắn mở phòng tập với chatLang en, không tạo ván 10 lượt', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(startRehearsal).mockResolvedValue(enState)
    render(<App />)
    await screen.findByRole('button', { name: /mẹ thấy điểm/i })
    await openOptions()
    expect(langGroup().getByRole('radio', { name: 'Tiếng Việt' })).toBeChecked() // mặc định theo ngôn ngữ giao diện
    expect(getScenarios).toHaveBeenLastCalledWith('vi')
    await openOptions()
    await userEvent.click(langGroup().getByRole('radio', { name: 'Tiếng Anh' }))
    expect(getScenarios).toHaveBeenLastCalledWith('en')
    await userEvent.click(await screen.findByRole('button', { name: /mum saw the 3\.5/i }))
    expect(startRehearsal).toHaveBeenCalledWith({ scenarioId: 's1', difficulty: 'medium', mode: 'ranked', channel: 'chat', chatLang: 'en' })
    expect(startGame).not.toHaveBeenCalled()
    expect(await screen.findByRole('heading', { level: 1, name: /mum/i })).toHaveAttribute('lang', 'en')
    expect(location.pathname).toBe('/practice/session/r1')
  })

  it('giao diện tiếng Anh: mặc định English; kênh thư gửi chatLang en và cách tập mặc định', async () => {
    rememberGuest()
    localStorage.setItem('do-danh:settings', JSON.stringify({ ...DEFAULT_SETTINGS, uiLang: 'en', defaultMode: 'unlimited' }))
    vi.mocked(startRehearsal).mockReturnValue(new Promise(() => {}))
    render(<App />)
    await screen.findByRole('button', { name: /mum saw the 3\.5/i })
    await openOptions()
    expect(langGroup().getByRole('radio', { name: 'English' })).toBeChecked()
    expect(getScenarios).toHaveBeenLastCalledWith('en')
    await openOptions()
    await userEvent.click(screen.getByText('Email'))
    await userEvent.click(screen.getByRole('button', { name: /mum saw the 3\.5/i }))
    expect(startRehearsal).toHaveBeenCalledWith({ scenarioId: 's1', difficulty: 'medium', mode: 'unlimited', channel: 'email', chatLang: 'en' })
  })

  it('giao diện tiếng Anh, chọn "Vietnamese": chọn rõ ván 10 lượt tiếng Việt', async () => {
    rememberGuest()
    localStorage.setItem('do-danh:settings', JSON.stringify({ ...DEFAULT_SETTINGS, uiLang: 'en' }))
    render(<App />)
    await screen.findByRole('button', { name: /mum saw the 3\.5/i })
    await openOptions()
    await userEvent.click(langGroup().getByRole('radio', { name: 'Vietnamese' }))
    await pickMom()
    expect(location.pathname).toMatch(/^\/play\//)
    expect(screen.getByText('Con ra đây.')).toBeInTheDocument()
    expect(startRehearsal).not.toHaveBeenCalled()
  })

  it('lựa chọn giữ trong phiên: sang màn khác rồi Back vẫn là tiếng Anh; Xoá khẩn cấp đưa về theo giao diện', async () => {
    rememberGuest()
    render(<App />)
    await screen.findByRole('button', { name: /mẹ thấy điểm/i })
    await openOptions()
    await userEvent.click(langGroup().getByRole('radio', { name: 'Tiếng Anh' }))
    await userEvent.click(screen.getByRole('button', { name: /tạo nhanh 1 câu/i }))
    expect(location.pathname).toBe('/practice/quick')
    await goBrowser(-1)
    expect(await screen.findByRole('button', { name: /mum saw the 3\.5/i })).toBeInTheDocument()
    await openOptions()
    expect(langGroup().getByRole('radio', { name: 'Tiếng Anh' })).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xoá sạch dữ liệu trên máy này' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Xoá sạch dữ liệu trên máy này?' })).getByRole('button', { name: 'Xoá sạch' }))
    expect(await screen.findByRole('button', { name: /chơi ngay/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /chơi ngay/i }))
    expect(await screen.findByRole('button', { name: /mẹ thấy điểm/i })).toBeInTheDocument()
    await openOptions()
    expect(langGroup().getByRole('radio', { name: 'Tiếng Việt' })).toBeChecked()
  })

  it('phòng tập tiếng Anh từ màn kịch bản lỗi: báo lỗi, vẫn ở màn chọn', async () => {
    rememberGuest()
    vi.mocked(startRehearsal).mockRejectedValue(new Error('AI đang bận, thử lại sau.'))
    render(<App />)
    await screen.findByRole('button', { name: /mẹ thấy điểm/i })
    await openOptions()
    await userEvent.click(langGroup().getByRole('radio', { name: 'Tiếng Anh' }))
    await userEvent.click(await screen.findByRole('button', { name: /mum saw the 3\.5/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('AI đang bận')
    expect(screen.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeInTheDocument()
  })
})

describe('phòng phân tích tâm lý (W4)', () => {
  const card = PLAYBOOK[0]
  const guestState: RehearsalState = {
    token: 't0',
    memory: [],
    scenarioId: card.scenarioId,
    partnerName: 'Linh',
    chatLang: 'vi',
    mode: 'ranked',
    goalType: card.goalType,
    channel: 'chat',
    difficulty: 'hard',
    score: 20,
    emotion: 'furious',
    patience: 8,
    patienceMax: 8,
    turnIndex: 0,
    status: 'playing',
    isEphemeral: true,
    opening: 'về rồi đấy à',
  }

  it('khách mở "Thẻ chiêu 30 giây" ở màn chọn, "Thử áp dụng" mở phòng tập với kịch bản và mục tiêu của thẻ, có mẹo ẩn được', async () => {
    rememberGuest()
    vi.mocked(startRehearsal).mockResolvedValue(guestState)
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /thẻ chiêu 30 giây/i }))
    const sheet = screen.getByRole('dialog', { name: 'Thẻ chiêu 30 giây' })
    await userEvent.click(within(sheet).getByRole('button', { name: `Thử áp dụng: ${card.vi.title}` }))
    expect(startRehearsal).toHaveBeenCalledWith({ scenarioId: card.scenarioId, goalType: card.goalType, mode: 'ranked', channel: 'chat', chatLang: 'vi' })
    expect(await screen.findByText('về rồi đấy à')).toBeInTheDocument()
    expect(location.pathname).toBe('/practice/session')
    expect(screen.queryByRole('dialog', { name: 'Thẻ chiêu 30 giây' })).not.toBeInTheDocument()
    const tip = screen.getByRole('complementary', { name: 'Chiêu đang tập' })
    expect(tip).toHaveTextContent(card.vi.good)
    await userEvent.click(within(tip).getByRole('button', { name: 'Ẩn chiêu đang tập' }))
    expect(screen.queryByRole('complementary', { name: 'Chiêu đang tập' })).not.toBeInTheDocument()
  })

  it('đang tập dở mà mở thẻ chiêu từ công cụ: hỏi lại trước khi sang phiên mới', async () => {
    rememberGuest()
    const other = PLAYBOOK[3]
    vi.mocked(startRehearsal).mockResolvedValueOnce(guestState).mockResolvedValueOnce({ ...guestState, scenarioId: other.scenarioId, partnerName: 'Mẹ', opening: 'Giải thích ngay' })
    vi.mocked(postRehearsalTurn).mockResolvedValue({ ...guestState, token: 't1', reply: 'Ừ.', bubbles: [], delta: 5, score: 25, turnIndex: 1, reasonCodes: [] })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /thẻ chiêu 30 giây/i }))
    await userEvent.click(screen.getByRole('button', { name: `Thử áp dụng: ${card.vi.title}` }))
    await sayTo('Anh xin lỗi em')
    expect(await screen.findByText('Ừ.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Công cụ tập' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Công cụ tập' })).getByRole('button', { name: /thẻ chiêu 30 giây/i }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Thẻ chiêu 30 giây' })).getByRole('button', { name: `Thử áp dụng: ${other.vi.title}` }))
    const confirm = screen.getByRole('dialog', { name: 'Sang phiên mới để thử chiêu này?' })
    expect(confirm).toHaveTextContent('Phiên đang tập không được lưu')
    expect(startRehearsal).toHaveBeenCalledTimes(1)
    await userEvent.click(within(confirm).getByRole('button', { name: 'Sang phiên mới' }))
    expect(await screen.findByText('Giải thích ngay')).toBeInTheDocument()
    expect(startRehearsal).toHaveBeenLastCalledWith(expect.objectContaining({ scenarioId: other.scenarioId, goalType: 'difficult_talk' }))
    expect(screen.getByRole('complementary', { name: 'Chiêu đang tập' })).toHaveTextContent(other.vi.title)
    expect(screen.queryByText('Ừ.')).not.toBeInTheDocument()
  })

  it('khách mở "Sổ tay của bạn": địa chỉ /notebook, lời mời đăng nhập dẫn tới form đăng nhập', async () => {
    rememberGuest()
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /sổ tay của bạn/i }))
    expect(location.pathname).toBe('/notebook')
    expect(screen.getByRole('heading', { name: 'Đăng nhập để dùng sổ tay' })).toBeInTheDocument()
    expect(listNotes).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    expect(location.pathname).toBe('/login')
  })

  it('đã đăng nhập: từ người quen bấm "Ghi chú về Lan" thì sổ tay lọc theo Lan', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: me, accountsEnabled: true })
    vi.mocked(listDossiers).mockResolvedValue({
      dossiers: [{ id: 'd1', name: 'Lan', likes: [], dislikes: [], commStyle: 'mixed', reasonDifficulty: 'medium', hideSecretWish: false, chatLang: 'vi', hasSecretWish: false, createdAt: 1, updatedAt: 1 }],
    })
    vi.mocked(listNotes).mockResolvedValue({ notes: [] })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /người quen của bạn/i }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ghi chú về Lan' }))
    expect(location.pathname).toBe('/notebook')
    expect(await screen.findByText('Chưa có ghi chú nào về Lan.')).toBeInTheDocument()
    expect(listNotes).toHaveBeenCalledWith('d1')
  })

  it('server tắt tài khoản: không có lối vào sổ tay', async () => {
    vi.mocked(getMe).mockResolvedValue({ user: null, accountsEnabled: false })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Tập với người thật' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /sổ tay của bạn/i })).not.toBeInTheDocument()
  })
})

