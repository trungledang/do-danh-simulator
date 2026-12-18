// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Sheet from './Sheet'

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Mở bảng
      </button>
      {isOpen && (
        <Sheet
          title="So sánh nhánh"
          onClose={() => {
            onClose()
            setIsOpen(false)
          }}
          footer={<button type="button">Xong</button>}
        >
          <input aria-label="Ô đầu" />
        </Sheet>
      )}
    </>
  )
}

describe('Sheet', () => {
  it('mở ra có tiêu đề làm nhãn và focus nằm trong bảng', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Mở bảng' }))
    const dialog = screen.getByRole('dialog', { name: 'So sánh nhánh' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
  })

  it('Esc đóng bảng và trả focus về nút đã mở', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'Mở bảng' })
    await userEvent.click(opener)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('nút ✕ đóng bảng', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Mở bảng' }))
    await userEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Tab ở nút cuối quay về nút đầu, Shift+Tab ở đầu sang nút cuối (không lọt ra ngoài)', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Mở bảng' }))
    const close = screen.getByRole('button', { name: 'Đóng' })
    const done = screen.getByRole('button', { name: 'Xong' })
    done.focus()
    await userEvent.tab()
    expect(close).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(done).toHaveFocus()
  })
})
