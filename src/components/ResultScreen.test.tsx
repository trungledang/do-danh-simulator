// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Scenario } from '../../shared/contract'
import ResultScreen, { type ResultData } from './ResultScreen'

const scenario: Scenario = {
  id: 'me',
  title: 'Mẹ thấy điểm 3.5 rồi!',
  emoji: '🩴',
  partnerName: 'Mẹ',
  persona: 'p',
  situation: 's',
  opening: 'o',
}

const won: ResultData = {
  status: 'won',
  score: 100,
  turnsUsed: 4,
  lastReply: 'Thôi được rồi, lần này mẹ tha.',
  secretWish: 'Muốn con gọi điện hỏi han thường xuyên',
  reasons: ['✓ Nhận lỗi cụ thể', '✓ Nhận lỗi cụ thể', '💡 Chạm đúng điều người ta thầm mong!', '✗ Đổ lỗi'],
}

const lost: ResultData = {
  status: 'lost',
  score: 0,
  turnsUsed: 6,
  lastReply: 'Đừng nhắn nữa.',
  secretWish: 'Muốn con gọi điện hỏi han thường xuyên',
  reasons: ['✗ Viện cớ, đổ lỗi', '✗ Viện cớ, đổ lỗi', '✓ Xưng hô lễ phép'],
}

const setup = (result: ResultData) => {
  const onReplay = vi.fn()
  const onPick = vi.fn()
  render(<ResultScreen scenario={scenario} result={result} onReplay={onReplay} onPick={onPick} />)
  return { onReplay, onPick }
}

describe('ResultScreen: thắng', () => {
  it('tiêu đề dùng tên nhân vật thật + số lượt, câu chốt, danh hiệu', () => {
    setup(won)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mẹ đã tha thứ sau 4 lượt 💯')
    expect(screen.getByText('Thôi được rồi, lần này mẹ tha.')).toBeInTheDocument()
    expect(screen.getByText('Thánh dỗ 👑')).toBeInTheDocument()
    expect(screen.queryByText(/người ấy|nhiệm vụ/i)).not.toBeInTheDocument()
  })

  it('tiết lộ điều thầm mong + "Bạn đã đoán ra!" khi có reason 💡', () => {
    setup(won)
    const card = screen.getByRole('region', { name: /thầm mong/i })
    expect(card).toHaveTextContent('Điều Mẹ thầm mong')
    expect(card).toHaveTextContent('Muốn con gọi điện hỏi han thường xuyên')
    expect(card).toHaveTextContent('Bạn đã đoán ra!')
  })

  it('không có 💡 thì "Lần sau thử nhé"', () => {
    setup({ ...won, reasons: ['✓ Nhận lỗi cụ thể'] })
    expect(screen.getByRole('region', { name: /thầm mong/i })).toHaveTextContent('Lần sau thử nhé')
  })

  it('tổng kết điểm mạnh từ reasons', () => {
    setup(won)
    expect(screen.getByText(/điểm mạnh của bạn/i)).toHaveTextContent('✓ Nhận lỗi cụ thể ×2')
  })
})

describe('ResultScreen: thua', () => {
  it('bị block, điểm cuối, câu cuối, nền tối', () => {
    setup(lost)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bạn đã bị Mẹ block 🚫')
    expect(screen.getByText(/điểm cuối: 0\/100 sau 6 lượt/i)).toBeInTheDocument()
    expect(screen.getByText('Đừng nhắn nữa.')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveClass('bg-night')
  })

  it('"Hoá ra Mẹ chỉ mong…" và lý do mất điểm nhiều nhất', () => {
    setup(lost)
    expect(screen.getByRole('region', { name: /thầm mong/i })).toHaveTextContent('Hoá ra Mẹ chỉ mong')
    expect(screen.getByText(/mất điểm nhiều nhất vì/i)).toHaveTextContent('✗ Viện cớ, đổ lỗi ×2')
  })

  it('không có secretWish thì không có card', () => {
    setup({ ...lost, secretWish: undefined })
    expect(screen.queryByRole('region', { name: /thầm mong/i })).not.toBeInTheDocument()
  })
})

describe('ResultScreen: huy hiệu mới', () => {
  it('liệt kê huy hiệu vừa đạt, kể cả khi thua', () => {
    setup({ ...lost, newBadges: ['blockedExpert'] })
    expect(screen.getByRole('region', { name: 'Huy hiệu mới' })).toHaveTextContent('Chuyên gia bị block')
  })

  it('khách, hoặc không có gì mới, thì không hiện', () => {
    setup({ ...won, newBadges: [] })
    expect(screen.queryByRole('region', { name: 'Huy hiệu mới' })).not.toBeInTheDocument()
  })
})

describe('ResultScreen: nút', () => {
  it('Chơi lại và Chọn kịch bản khác', async () => {
    const { onReplay, onPick } = setup(won)
    await userEvent.click(screen.getByRole('button', { name: /chơi lại/i }))
    await userEvent.click(screen.getByRole('button', { name: /chọn kịch bản khác/i }))
    expect(onReplay).toHaveBeenCalled()
    expect(onPick).toHaveBeenCalled()
  })

  it('Copy kết quả: ghi vào clipboard danh hiệu + tên + số lượt', async () => {
    const user = userEvent.setup()
    setup(won)
    await user.click(screen.getByRole('button', { name: /copy kết quả/i }))
    const text = await navigator.clipboard.readText()
    expect(text).toContain('Thánh dỗ 👑')
    expect(text).toContain('Mẹ')
    expect(text).toContain('4 lượt')
    expect(await screen.findByText(/đã copy/i)).toBeInTheDocument()
  })
})
