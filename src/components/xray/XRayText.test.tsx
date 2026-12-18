// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { XRayHighlight } from '../../../shared/contract'
import XRayLegend from './XRayLegend'
import XRayText from './XRayText'

const body = 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.'
const blame: XRayHighlight = {
  start: body.indexOf('Nhưng'),
  end: body.length,
  paragraph: 1,
  tone: 'red',
  kind: 'blame',
  fix: 'Lần sau em sẽ tự đặt nhắc, anh không phải nhắc em nữa.',
  source: 'code',
}
const owned: XRayHighlight = { start: 0, end: body.indexOf('\n'), paragraph: 0, tone: 'green', kind: 'responsibility', source: 'ai' }

describe('XRayText', () => {
  it('không có mục nào: chỉ là chữ, không có nút', () => {
    const { container } = render(<XRayText text={body} highlights={[]} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container.querySelector('p')?.textContent).toBe(body) // giữ nguyên xuống dòng
  })

  it('mỗi câu được soi là một nút có tên đọc được (màu + loại + câu), theo thứ tự trong thư', () => {
    render(<XRayText text={body} highlights={[blame, owned]} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('data-tone'))).toEqual(['green', 'red'])
    expect(buttons[1]).toHaveAccessibleName('Đỏ, đổ lỗi cho người kia: Nhưng mà anh cũng có lỗi vì không nhắc em.')
    expect(buttons[0]).toHaveTextContent('✓') // ký hiệu, không chỉ dựa vào màu
  })

  it('chạm câu đỏ ở đoạn 2: mở bảng có câu, nhãn tiếng Việt và gợi ý sửa', async () => {
    render(<XRayText text={body} highlights={[blame]} />)
    await userEvent.click(screen.getByRole('button', { name: /^Đỏ/ }))
    const sheet = screen.getByRole('dialog', { name: 'Soi câu này' })
    expect(within(sheet).getByText('Nhưng mà anh cũng có lỗi vì không nhắc em.')).toBeInTheDocument()
    expect(sheet).toHaveTextContent('Đỏ · Đổ lỗi cho người kia')
    expect(within(sheet).getByRole('heading', { name: 'Thử viết lại' })).toBeInTheDocument()
    expect(sheet).toHaveTextContent('Lần sau em sẽ tự đặt nhắc')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('câu xanh không có gợi ý sửa thì khen giữ nguyên', async () => {
    render(<XRayText text={body} highlights={[owned]} />)
    await userEvent.click(screen.getByRole('button', { name: /^Xanh, nhận lỗi cụ thể/ }))
    expect(screen.getByRole('dialog')).toHaveTextContent('cứ giữ như vậy')
    expect(screen.getByRole('dialog')).toHaveTextContent('AI chỉ ra câu này.')
  })

  it('vị trí hỏng từ server không làm mất chữ', () => {
    const { container } = render(<XRayText text="Em xin lỗi." highlights={[{ ...blame, start: 3, end: 500 }]} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container).toHaveTextContent('Em xin lỗi.')
  })
})

describe('XRayLegend', () => {
  it('một dòng nói nghĩa ba màu bằng chữ', () => {
    render(<XRayLegend />)
    expect(document.body).toHaveTextContent('Đỏ: dễ gây phật ý')
    expect(document.body).toHaveTextContent('Vàng: câu rỗng')
    expect(document.body).toHaveTextContent('Xanh: chạm lòng')
  })
})
