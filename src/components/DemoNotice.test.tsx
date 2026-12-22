// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { UiLangContext } from '../lib/uiLang'
import DemoNotice from './DemoNotice'

describe('DemoNotice (F79)', () => {
  it('nói rõ nội dung đi tới AI gói miễn phí, có thể bị người duyệt đọc, và nút nói đúng việc', async () => {
    const onAccept = vi.fn()
    render(<DemoNotice onAccept={onAccept} onClose={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: 'Trước khi dùng thử' })
    expect(dialog).toHaveTextContent('Gemini')
    expect(dialog).toHaveTextContent('người duyệt của Google có thể đọc')
    expect(dialog).toHaveTextContent('18 tuổi')
    await userEvent.click(screen.getByRole('button', { name: 'Mình hiểu, vào dùng thử' }))
    expect(onAccept).toHaveBeenCalledOnce()
  })

  it('trình duyệt đóng hộp (Esc) chỉ đóng lần này, không tính là đã đọc', () => {
    const onAccept = vi.fn()
    const onClose = vi.fn()
    render(<DemoNotice onAccept={onAccept} onClose={onClose} />)
    act(() => (screen.getByRole('dialog') as HTMLDialogElement).close()) // jsdom chưa tự đóng <dialog> khi bấm Esc
    expect(onClose).toHaveBeenCalledOnce()
    expect(onAccept).not.toHaveBeenCalled()
  })

  it('giao diện tiếng Anh', () => {
    render(
      <UiLangContext value="en">
        <DemoNotice onAccept={() => {}} onClose={() => {}} />
      </UiLangContext>,
    )
    expect(screen.getByRole('dialog', { name: 'Before you try it' })).toHaveTextContent("Google's human reviewers may read it")
    expect(screen.getByRole('button', { name: 'Got it, start the demo' })).toBeInTheDocument()
  })
})
