// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PLAYBOOK } from '../../../shared/playbook'
import { ApiRequestError } from '../../lib/apiError'
import { createNote } from '../../lib/labApi'
import PlaybookSheet from './PlaybookSheet'
import PlaybookTip from './PlaybookTip'

vi.mock('../../lib/labApi', () => ({ createNote: vi.fn() }))
const createMock = vi.mocked(createNote)

const first = PLAYBOOK[0]
const firstCard = () => screen.getByRole('article', { name: first.vi.title })

beforeEach(() => {
  createMock.mockReset()
})

describe('PlaybookSheet', () => {
  it('mỗi thẻ có câu Sai và câu Đỉnh kèm ký hiệu và chữ, cơ chế, nguyên lý', () => {
    render(<PlaybookSheet isLoggedIn={false} onTry={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Thẻ chiêu 30 giây' })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(PLAYBOOK.length)
    const card = within(firstCard())
    expect(card.getByText(first.vi.bad).parentElement).toHaveTextContent(`✗ Sai: ${first.vi.bad}`)
    expect(card.getByText(first.vi.good).parentElement).toHaveTextContent(`✓ Đỉnh: ${first.vi.good}`)
    expect(card.getByText(first.vi.mechanism, { exact: false })).toBeInTheDocument()
    expect(card.getByText(/Xin lỗi 6 phần \(Lewicki\) · Xin lỗi/)).toBeInTheDocument()
  })

  it('"Thử áp dụng" gọi onTry với đúng thẻ (kịch bản và mục tiêu của thẻ)', async () => {
    const onTry = vi.fn()
    render(<PlaybookSheet isLoggedIn={false} onTry={onTry} onClose={() => {}} />)
    await userEvent.click(within(firstCard()).getByRole('button', { name: `Thử áp dụng: ${first.vi.title}` }))
    expect(onTry).toHaveBeenCalledWith(first)
    expect(onTry.mock.calls[0][0]).toMatchObject({ scenarioId: 'nguoi-yeu-ky-niem', goalType: 'apology' })
  })

  it('mở phòng tập lỗi thì báo lỗi, nút bấm lại được', async () => {
    const onTry = vi.fn().mockRejectedValueOnce(new Error('Không kết nối được máy chủ')).mockResolvedValueOnce(undefined)
    render(<PlaybookSheet isLoggedIn={false} onTry={onTry} onClose={() => {}} />)
    const button = within(firstCard()).getByRole('button', { name: /^Thử áp dụng/ })
    await userEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ')
    expect(button).toBeEnabled()
    await userEvent.click(button)
    expect(onTry).toHaveBeenCalledTimes(2)
  })

  it('khách không thấy nút Ghim (không có nút giả)', () => {
    render(<PlaybookSheet isLoggedIn={false} onTry={() => {}} onClose={() => {}} />)
    expect(screen.queryByRole('button', { name: /^Ghim vào sổ tay/ })).not.toBeInTheDocument()
  })

  it('đã đăng nhập: Ghim lưu thẻ vào sổ tay dạng playbook_pin, xong thì báo đã ghim', async () => {
    createMock.mockResolvedValue({ note: { id: 'n1', kind: 'playbook_pin', title: '', content: '', tags: [], createdAt: 0, updatedAt: 0 } })
    render(<PlaybookSheet isLoggedIn onTry={() => {}} onClose={() => {}} />)
    await userEvent.click(within(firstCard()).getByRole('button', { name: `Ghim vào sổ tay: ${first.vi.title}` }))
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ kind: 'playbook_pin', title: first.vi.title, tags: ['lewicki'] }))
    expect(await within(firstCard()).findByRole('button', { name: `Ghim vào sổ tay: ${first.vi.title}` })).toHaveTextContent('Đã ghim ✓')
  })

  it('sổ tay đầy (409) thì nói rõ cách sửa', async () => {
    createMock.mockRejectedValue(new ApiRequestError(409, 'quá 200'))
    render(<PlaybookSheet isLoggedIn onTry={() => {}} onClose={() => {}} />)
    await userEvent.click(within(firstCard()).getByRole('button', { name: /^Ghim vào sổ tay/ }))
    expect(await within(firstCard()).findByRole('alert')).toHaveTextContent('Sổ tay đã đủ 200 ghi chú')
  })

  it('giao diện tiếng Anh dùng bản EN viết riêng', () => {
    render(<PlaybookSheet uiLang="en" isLoggedIn={false} onTry={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: '30-second moves' })).toBeInTheDocument()
    const card = within(screen.getByRole('article', { name: first.en.title }))
    expect(card.getByText(first.en.bad).parentElement).toHaveTextContent(`✗ Avoid: ${first.en.bad}`)
    expect(card.getByRole('button', { name: `Try it: ${first.en.title}` })).toBeInTheDocument()
  })
})

describe('PlaybookTip', () => {
  it('nhắc câu đỉnh của thẻ, bấm ✕ thì ẩn', async () => {
    const onDismiss = vi.fn()
    render(<PlaybookTip card={first} onDismiss={onDismiss} />)
    const tip = screen.getByRole('complementary', { name: 'Chiêu đang tập' })
    expect(tip).toHaveTextContent(first.vi.title)
    expect(tip).toHaveTextContent(`✓ Đỉnh: ${first.vi.good}`)
    await userEvent.click(screen.getByRole('button', { name: 'Ẩn chiêu đang tập' }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })
})
