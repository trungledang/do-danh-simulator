// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ChatBubble from './ChatBubble'

describe('ChatBubble', () => {
  it('tin nhân vật nằm bên trái, tin người chơi bên phải', () => {
    render(
      <>
        <ChatBubble role="partner" text="Hừ." />
        <ChatBubble role="user" text="Em xin lỗi" />
      </>,
    )
    expect(screen.getByText('Hừ.').closest('li')).toHaveClass('justify-start')
    expect(screen.getByText('Em xin lỗi').closest('li')).toHaveClass('justify-end')
  })

  it('hiện reasons thành chip theo loại ✓ ~ ✗ 💡', () => {
    render(
      <ChatBubble
        role="partner"
        text="Ừ."
        reasons={['✓ Nhận lỗi cụ thể', '~ Hứa chung chung', '✗ Đổ lỗi', '💡 Chạm điều thầm mong!']}
      />,
    )
    const list = screen.getByRole('list', { name: /vì sao/i })
    const chips = within(list).getAllByRole('listitem')
    expect(chips.map((c) => c.dataset.tone)).toEqual(['good', 'neutral', 'bad', 'wish'])
    expect(chips[0]).toHaveClass('text-emotion-happy')
    expect(chips[2]).toHaveClass('text-emotion-furious')
    expect(chips[3]).toHaveClass('bg-primary-soft', 'font-bold')
  })

  it('seen: hiện "Đã xem" dưới bubble người chơi', () => {
    render(<ChatBubble role="user" text="Em xin lỗi" seen />)
    expect(screen.getByText('Đã xem')).toBeInTheDocument()
  })

  it('không có reasons thì không có danh sách chip', () => {
    render(<ChatBubble role="partner" text="Ừ." />)
    expect(screen.queryByRole('list', { name: /vì sao/i })).not.toBeInTheDocument()
  })

  it('bubble đang gõ', () => {
    render(<ChatBubble role="partner" typing partnerName="Linh" />)
    expect(screen.getByRole('status')).toHaveTextContent('Linh đang gõ…')
  })

  it('W4: bong bóng dùng token theo kiểu chat (warm/zalo đổi ở <html>, không đổi class)', () => {
    render(
      <>
        <ChatBubble role="partner" text="Hừ." />
        <ChatBubble role="user" text="Em xin lỗi" />
      </>,
    )
    expect(screen.getByText('Em xin lỗi')).toHaveClass('bg-bubble-user', 'text-on-bubble-user', 'px-bubble-x', 'py-bubble-y')
    expect(screen.getByText('Hừ.')).toHaveClass('bg-card', 'px-bubble-x', 'py-bubble-y')
  })
})
