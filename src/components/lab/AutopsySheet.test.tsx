// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutopsyRequest, AutopsyResponse } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { createNote, getAutopsy } from '../../lib/labApi'
import AutopsySheet from './AutopsySheet'

vi.mock('../../lib/labApi', () => ({ getAutopsy: vi.fn(), createNote: vi.fn() }))
const autopsyMock = vi.mocked(getAutopsy)
const createMock = vi.mocked(createNote)

const request: AutopsyRequest = { turns: [{ text: 'thôi mà', reasonCodes: ['MINIMIZE'], delta: -5 }], partnerName: 'Lan' }
const result = (over: Partial<AutopsyResponse> = {}): AutopsyResponse => ({
  turns: [
    { index: 0, text: 'thôi mà', verdict: 'bad', principle: 'gottman', why: 'Coi nhẹ làm người kia thấy bị gạt đi.', rewrite: 'Anh xin lỗi, anh không nên gạt đi.', reasonCodes: ['MINIMIZE'] },
    { index: 1, text: 'xin lỗi em', verdict: 'good', principle: 'lewicki', why: 'Nhận lỗi cụ thể.', reasonCodes: ['RESPONSIBILITY_HIGH'] },
  ],
  keyLesson: 'Nhận lỗi trước, giải thích sau.',
  isPartial: false,
  ...over,
})

const first = () => screen.getByRole('article', { name: 'Câu 1: Làm chuyện tệ hơn' })

beforeEach(() => {
  autopsyMock.mockReset()
  createMock.mockReset()
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard')
})

describe('AutopsySheet', () => {
  it('đang tải rồi hiện bài học chính ở trên và từng câu có đánh giá bằng ký hiệu + chữ', async () => {
    autopsyMock.mockResolvedValue(result())
    render(<AutopsySheet request={request} isLoggedIn={false} onClose={() => {}} />)
    expect(screen.getByRole('status', { name: 'Đang phân tích từng câu…' })).toBeInTheDocument()
    expect(autopsyMock).toHaveBeenCalledWith(request)

    const lesson = await screen.findByRole('region', { name: /Bài học chính/ })
    expect(lesson).toHaveTextContent('Nhận lỗi trước, giải thích sau.')
    const items = within(screen.getByRole('list', { name: 'Phân tích sau trận' })).getAllByRole('article')
    expect(items).toHaveLength(2)
    expect(lesson.compareDocumentPosition(items[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    const bad = within(first())
    expect(bad.getByText('Làm chuyện tệ hơn').parentElement).toHaveTextContent('✗ Làm chuyện tệ hơn')
    expect(bad.getByText(/Bốn kỵ sĩ \(Gottman\)/)).toBeInTheDocument()
    expect(bad.getByText(/Coi nhẹ làm người kia thấy bị gạt đi/)).toBeInTheDocument()
    expect(bad.getByText('Anh xin lỗi, anh không nên gạt đi.')).toBeInTheDocument()

    const good = within(screen.getByRole('article', { name: 'Câu 2: Nên giữ' }))
    expect(good.getByText('Nên giữ').parentElement).toHaveTextContent('✓ Nên giữ')
    expect(good.queryByText('Thử nói thế này')).not.toBeInTheDocument() // câu tốt không có bản viết lại
  })

  it('AI bận (isPartial): báo chưa mất lượt, không có câu viết lại thì không có nút Chép', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn() }, configurable: true })
    autopsyMock.mockResolvedValue(result({ isPartial: true, turns: [{ ...result().turns[0], rewrite: undefined }] }))
    render(<AutopsySheet request={request} isLoggedIn onClose={() => {}} />)
    expect(await screen.findByText('AI đang bận, đây là phần tự chấm được. Bạn chưa mất lượt.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Chép' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Lưu vào sổ tay/ })).not.toBeInTheDocument()
  })

  it('khách chép được câu viết lại nhưng không có nút Lưu vào sổ tay', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    autopsyMock.mockResolvedValue(result())
    render(<AutopsySheet request={request} isLoggedIn={false} onClose={() => {}} />)
    await screen.findByRole('list', { name: 'Phân tích sau trận' })
    expect(screen.queryByRole('button', { name: /Lưu vào sổ tay/ })).not.toBeInTheDocument()
    await userEvent.click(within(first()).getByRole('button', { name: 'Chép' }))
    expect(writeText).toHaveBeenCalledWith('Anh xin lỗi, anh không nên gạt đi.')
    expect(within(first()).getByRole('button', { name: 'Đã chép ✓' })).toBeInTheDocument()
  })

  it('đã đăng nhập: lưu câu viết lại vào sổ tay (kind phrase, tiêu đề là nguyên lý, gắn hồ sơ)', async () => {
    autopsyMock.mockResolvedValue(result())
    createMock.mockResolvedValue({ note: { id: 'n1', kind: 'phrase', title: '', content: '', tags: [], createdAt: 0, updatedAt: 0 } })
    render(<AutopsySheet request={request} isLoggedIn dossierId="d1" onClose={() => {}} />)
    await screen.findByRole('list', { name: 'Phân tích sau trận' })
    await userEvent.click(within(first()).getByRole('button', { name: 'Lưu vào sổ tay: câu 1' }))
    expect(createMock).toHaveBeenCalledWith({
      kind: 'phrase',
      title: 'Bốn kỵ sĩ (Gottman)',
      content: 'Anh xin lỗi, anh không nên gạt đi.',
      tags: ['gottman'],
      dossierId: 'd1',
    })
    expect(await within(first()).findByText('Đã lưu ✓')).toBeInTheDocument()
  })

  it('lưu lỗi 401 thì báo đăng nhập lại, không làm mất phân tích', async () => {
    autopsyMock.mockResolvedValue(result())
    createMock.mockRejectedValue(new ApiRequestError(401, 'x'))
    render(<AutopsySheet request={request} isLoggedIn onClose={() => {}} />)
    await screen.findByRole('list', { name: 'Phân tích sau trận' })
    await userEvent.click(within(first()).getByRole('button', { name: /Lưu vào sổ tay/ }))
    expect(await within(first()).findByRole('alert')).toHaveTextContent('Phiên đăng nhập đã hết')
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('429 hết lượt: hiện câu của server và nút Thử lại gọi lại đúng body', async () => {
    autopsyMock.mockRejectedValueOnce(new ApiRequestError(429, 'Bạn đã dùng hết lượt AI hôm nay, thử lại sau 30 giây.', { retryAfterSeconds: 30 }))
    autopsyMock.mockResolvedValueOnce(result())
    render(<AutopsySheet request={request} isLoggedIn={false} onClose={() => {}} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã dùng hết lượt AI hôm nay')
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('region', { name: /Bài học chính/ })).toBeInTheDocument()
    expect(autopsyMock).toHaveBeenCalledTimes(2)
    expect(autopsyMock).toHaveBeenLastCalledWith(request)
  })
})
