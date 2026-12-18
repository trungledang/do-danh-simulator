// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PracticeEntry from './PracticeEntry'

describe('PracticeEntry', () => {
  it('khách thấy tạo nhanh và nhập ảnh, không thấy người quen', async () => {
    const onQuickCreate = vi.fn()
    const onImport = vi.fn()
    render(<PracticeEntry isLoggedIn={false} onQuickCreate={onQuickCreate} onImport={onImport} onPeople={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Tập với người thật' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /người quen của bạn/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /tạo nhanh bằng một câu/i }))
    await userEvent.click(screen.getByRole('button', { name: /nhập ảnh chụp đoạn chat/i }))
    expect(onQuickCreate).toHaveBeenCalledOnce()
    expect(onImport).toHaveBeenCalledOnce()
  })

  it('đã đăng nhập có thêm "Người quen của bạn"', async () => {
    const onPeople = vi.fn()
    render(<PracticeEntry isLoggedIn onQuickCreate={() => {}} onImport={() => {}} onPeople={onPeople} />)
    await userEvent.click(screen.getByRole('button', { name: /người quen của bạn/i }))
    expect(onPeople).toHaveBeenCalledOnce()
  })
})
