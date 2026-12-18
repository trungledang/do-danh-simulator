// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { privacyVault } from '../../lib/privacyVault'
import LocalHistorySheet from './LocalHistorySheet'

beforeEach(async () => {
  await privacyVault.clear()
})

describe('LocalHistorySheet (lịch sử luyện tập trên máy này)', () => {
  it('chưa có phiên: nói rõ là trống và kho tự xoá sau bao lâu', async () => {
    render(<LocalHistorySheet ttlHours={24} onClose={vi.fn()} />)
    expect(await screen.findByText(/chưa có phiên nào trên máy này/i)).toBeInTheDocument()
    expect(screen.getByText(/tự xoá sau 24 giờ/i)).toBeInTheDocument()
    expect(screen.getByText(/không tập tiếp được/i)).toBeInTheDocument() // nói thật: chỉ đọc lại
  })

  it('có phiên: mở một phiên để đọc lại cuộc trò chuyện kèm chip lý do, không có ô nhập', async () => {
    await privacyVault.save({
      id: 'a',
      partnerName: 'Lan',
      avatar: '🌸',
      channel: 'chat',
      chatLang: 'vi',
      mode: 'ranked',
      status: 'won',
      score: 100,
      opening: 'Có gì thì nói đi.',
      turns: [{ user: 'Mình xin lỗi', replies: ['Thôi được.', 'Lần sau nhớ nhé.'], delta: 19, reasonCodes: ['RESPONSIBILITY_HIGH'] }],
    })
    render(<LocalHistorySheet ttlHours={1} onClose={vi.fn()} />)
    await userEvent.click(await screen.findByRole('button', { name: /lan.*1 lượt.*đã nguôi/i }))
    const chat = screen.getByRole('list', { name: 'Cuộc trò chuyện lưu trên máy' })
    expect(chat).toHaveTextContent('Có gì thì nói đi.')
    expect(chat).toHaveTextContent('Mình xin lỗi')
    expect(screen.getByText('Lần sau nhớ nhé.')).toBeInTheDocument()
    expect(screen.getByText('✓ Nhận lỗi cụ thể')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '← Danh sách' }))
    expect(screen.getByRole('button', { name: /lan/i })).toBeInTheDocument()
  })

  it('đọc kho lỗi (trình duyệt chặn): báo lỗi rõ ràng', async () => {
    vi.spyOn(privacyVault, 'list').mockRejectedValueOnce(new Error('chặn'))
    render(<LocalHistorySheet ttlHours={24} onClose={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/không cho đọc kho trên máy/i)
  })
})
