// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PracticeEntry from './PracticeEntry'

describe('PracticeEntry', () => {
  it('khách thấy tạo nhanh và nhập ảnh, không thấy người quen', async () => {
    const onQuickCreate = vi.fn()
    const onImport = vi.fn()
    render(<PracticeEntry isLoggedIn={false} onQuickCreate={onQuickCreate} onImport={onImport} onPeople={() => {}} onPresend={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Tập với người thật' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /người quen của bạn/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /tạo nhanh bằng một câu/i }))
    await userEvent.click(screen.getByRole('button', { name: /nhập ảnh chụp đoạn chat/i }))
    expect(onQuickCreate).toHaveBeenCalledOnce()
    expect(onImport).toHaveBeenCalledOnce()
  })

  it('đã đăng nhập có thêm "Người quen của bạn"', async () => {
    const onPeople = vi.fn()
    render(<PracticeEntry isLoggedIn onQuickCreate={() => {}} onImport={() => {}} onPeople={onPeople} onPresend={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /người quen của bạn/i }))
    expect(onPeople).toHaveBeenCalledOnce()
  })

  it('khách lẫn người đã đăng nhập đều có "Kiểm tra tin trước khi gửi" kèm một dòng giải thích', async () => {
    const onPresend = vi.fn()
    render(<PracticeEntry isLoggedIn={false} onQuickCreate={() => {}} onImport={() => {}} onPeople={() => {}} onPresend={onPresend} />)
    const row = screen.getByRole('button', { name: /kiểm tra tin trước khi gửi/i })
    expect(row).toHaveTextContent('Dán tin nháp, xem người nhận sẽ thấy sao')
    await userEvent.click(row)
    expect(onPresend).toHaveBeenCalledOnce()
  })

  it('W4: có lối vào "Thẻ chiêu 30 giây" kèm một dòng giải thích', async () => {
    const onPlaybook = vi.fn()
    render(<PracticeEntry isLoggedIn={false} onQuickCreate={() => {}} onImport={() => {}} onPeople={() => {}} onPresend={() => {}} onPlaybook={onPlaybook} />)
    const row = screen.getByRole('button', { name: /thẻ chiêu 30 giây/i })
    expect(row).toHaveTextContent('Một câu sai, một câu đỉnh, học trong nửa phút')
    await userEvent.click(row)
    expect(onPlaybook).toHaveBeenCalledOnce()
  })

  it('W4: có lối vào "Sổ tay của bạn" cho cả khách', async () => {
    const onNotebook = vi.fn()
    render(<PracticeEntry isLoggedIn={false} onQuickCreate={() => {}} onImport={() => {}} onPeople={() => {}} onPresend={() => {}} onNotebook={onNotebook} />)
    await userEvent.click(screen.getByRole('button', { name: /sổ tay của bạn/i }))
    expect(onNotebook).toHaveBeenCalledOnce()
  })
})

