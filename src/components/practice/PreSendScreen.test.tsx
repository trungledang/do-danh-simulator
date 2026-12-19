// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PreSendResponse } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { checkPresend } from '../../lib/rehearsalApi'
import PreSendScreen from './PreSendScreen'

vi.mock('../../lib/rehearsalApi', () => ({ checkPresend: vi.fn() }))
const presendMock = vi.mocked(checkPresend)

const draft = 'Em xin lỗi vì về muộn. Nhưng mà em bận thật.'
const good = (over: Partial<PreSendResponse> = {}): PreSendResponse => ({
  impact: 'good',
  forecast: 'Người nhận thấy bạn nhận lỗi thật lòng.',
  reasonCodes: ['RESPONSIBILITY_HIGH'],
  highlights: [{ start: draft.indexOf('Nhưng'), end: draft.length, paragraph: 0, tone: 'red', kind: 'defensive', fix: 'Bỏ câu này đi.', source: 'code' }],
  suggestions: ['Em xin lỗi vì về muộn mà không báo.', 'Em xin lỗi, lần sau em nhắn trước nhé.', 'bản thứ ba không được hiện'],
  isPartial: false,
  ...over,
})

const setup = () => {
  const onBack = vi.fn()
  render(<PreSendScreen onBack={onBack} />)
  return { onBack, field: screen.getByLabelText('Tin bạn định gửi') }
}
const check = async (text = draft) => {
  await userEvent.type(screen.getByLabelText('Tin bạn định gửi'), text)
  await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }))
}

beforeEach(() => {
  presendMock.mockReset()
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard')
})

describe('PreSendScreen', () => {
  it('chưa gõ gì thì chưa kiểm tra được', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Kiểm tra' })).toBeDisabled()
  })

  it('kết quả tốt: nhãn có ký hiệu, dự báo, câu được soi, chip lý do, đúng 2 bản sửa', async () => {
    presendMock.mockResolvedValue(good())
    setup()
    await userEvent.type(screen.getByLabelText('Gửi cho ai, chuyện gì?'), 'người yêu, giận vì về muộn')
    await userEvent.click(screen.getByText('Email / Tâm thư'))
    await userEvent.click(screen.getByText('Nói chuyện khó'))
    await check(`  ${draft}  `)
    expect(presendMock).toHaveBeenCalledWith({ text: draft, context: 'người yêu, giận vì về muộn', channel: 'email', goalType: 'difficult_talk', chatLang: 'vi' })
    const heading = await screen.findByRole('heading', { name: 'Nên gửi' })
    expect(heading).toHaveFocus()
    expect(screen.getByText('Người nhận thấy bạn nhận lỗi thật lòng.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Đỏ, phòng thủ, chống chế: Nhưng mà em bận thật\./ })).toBeInTheDocument()
    expect(screen.getByText('✓ Nhận lỗi cụ thể')).toBeInTheDocument()
    expect(screen.getAllByRole('article', { name: /^Bản sửa/ })).toHaveLength(2)
    expect(screen.queryByText('bản thứ ba không được hiện')).not.toBeInTheDocument()
    expect(screen.queryByText(/AI đang bận/)).not.toBeInTheDocument()
  })

  it.each([
    ['mixed', 'Gửi được, nên sửa nhẹ'],
    ['risky', 'Dễ làm chuyện tệ hơn'],
  ] as const)('dự báo %s có nhãn riêng', async (impact, label) => {
    presendMock.mockResolvedValue(good({ impact }))
    setup()
    await check()
    expect(await screen.findByRole('heading', { name: label })).toBeInTheDocument()
  })

  it('"Dùng bản này" thay chữ trong ô nháp', async () => {
    presendMock.mockResolvedValue(good())
    const { field } = setup()
    await check()
    const second = await screen.findByRole('article', { name: 'Bản sửa 2' })
    await userEvent.click(within(second).getByRole('button', { name: 'Dùng bản này' }))
    expect(field).toHaveValue('Em xin lỗi, lần sau em nhắn trước nhé.')
    expect(field).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Đã đưa bản sửa vào ô tin nhắn')
  })

  it('"Chép" chép bản sửa và báo đã chép; máy không có clipboard thì không có nút Chép', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    presendMock.mockResolvedValue(good())
    setup()
    await check()
    const first = await screen.findByRole('article', { name: 'Bản sửa 1' })
    await userEvent.click(within(first).getByRole('button', { name: 'Chép' }))
    expect(writeText).toHaveBeenCalledWith('Em xin lỗi vì về muộn mà không báo.')
    expect(within(first).getByRole('button', { name: /đã chép/i })).toBeInTheDocument()
  })

  it('không có clipboard: không hiện nút Chép (không có nút giả)', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    presendMock.mockResolvedValue(good())
    setup()
    await check()
    const first = await screen.findByRole('article', { name: 'Bản sửa 1' })
    expect(within(first).queryByRole('button', { name: 'Chép' })).not.toBeInTheDocument()
    expect(within(first).getByRole('button', { name: 'Dùng bản này' })).toBeInTheDocument()
  })

  it('AI bận: báo mới soi được phần tự kiểm, chưa mất lượt', async () => {
    presendMock.mockResolvedValue(good({ impact: 'mixed', isPartial: true, suggestions: [], forecast: '' }))
    setup()
    await check()
    expect(await screen.findByText('AI đang bận, mới soi được phần tự kiểm. Bạn chưa mất lượt.')).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: /^Bản sửa/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Đỏ/ })).toBeInTheDocument()
  })

  it('có dấu hiệu khủng hoảng: hiện bảng hỗ trợ thay cho phân tích', async () => {
    presendMock.mockResolvedValue(
      good({ safety: { kind: 'self_harm', title: 'Mình ở đây', message: 'Bạn không một mình.', hotlines: [{ label: 'Cấp cứu', number: '115' }] } }),
    )
    const { field } = setup()
    await check()
    expect(await screen.findByRole('heading', { name: /mình ở đây/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /115/ })).toHaveAttribute('href', 'tel:115')
    expect(screen.queryByRole('heading', { name: /nên gửi/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('article', { name: /^Bản sửa/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mình ổn, tập tiếp' }))
    expect(screen.queryByRole('heading', { name: /mình ở đây/i })).not.toBeInTheDocument()
    expect(field).toHaveValue(draft)
  })

  it.each([
    [new ApiRequestError(429, 'Hôm nay bạn đã dùng hết lượt AI, mai quay lại nhé'), 'Hôm nay bạn đã dùng hết lượt AI, mai quay lại nhé'],
    [new ApiRequestError(400, 'Tin nhắn quá dài'), 'Tin nhắn quá dài'],
    [new Error('Không kết nối được máy chủ, kiểm tra mạng rồi thử lại nhé.'), 'Không kết nối được máy chủ'],
  ])('lỗi %s: báo rõ và giữ nguyên tin nháp', async (err, text) => {
    presendMock.mockRejectedValue(err)
    const { field } = setup()
    await check()
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(field).toHaveValue(draft)
    expect(screen.getByRole('button', { name: 'Kiểm tra' })).toBeEnabled()
  })

  it('nút ← quay lại', async () => {
    const { onBack } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Quay lại chọn kịch bản' }))
    expect(onBack).toHaveBeenCalledOnce()
  })
})

it('nháp từ phòng tập giữ đủ thư dài, cho chép bản tự sửa và chỉ gửi AI khi bấm kiểm tra', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  const message = 'abc '.repeat(500)
  render(<PreSendScreen onBack={vi.fn()} initial={{ message, subject: 'About Friday', channel: 'email', chatLang: 'en', goalType: 'difficult_talk' }} />)
  const box = screen.getByLabelText('Tin bạn định gửi')
  expect(box).toHaveValue(message)
  expect(screen.getByRole('button', { name: 'Kiểm tra' })).toBeDisabled()
  expect(screen.getByRole('radio', { name: 'Nói chuyện khó' })).toBeChecked()
  await userEvent.clear(box)
  await userEvent.type(box, 'I can help on Friday.')
  await userEvent.click(screen.getByRole('button', { name: 'Chép nháp của tôi' }))
  expect(writeText).toHaveBeenCalledWith('I can help on Friday.')
  expect(screen.getByText('About Friday')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Chép tiêu đề' }))
  expect(writeText).toHaveBeenLastCalledWith('About Friday')
  expect(presendMock).not.toHaveBeenCalled()
})
