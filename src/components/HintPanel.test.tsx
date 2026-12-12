// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '../../shared/contract'
import { postHint } from '../lib/api'
import { ApiRequestError } from '../lib/apiError'
import HintPanel from './HintPanel'

vi.mock('../lib/api', () => ({ postHint: vi.fn() }))
const postHintMock = vi.mocked(postHint)

const history: ChatMessage[] = [{ role: 'partner', text: 'Hừ.' }]

const setup = (disabled = false) => {
  const onUse = vi.fn()
  render(<HintPanel scenarioId="s1" history={history} score={30} disabled={disabled} onUse={onUse} />)
  return { onUse, button: screen.getByRole('button', { name: /hỏi quân sư/i }) }
}

beforeEach(() => {
  postHintMock.mockReset()
})

describe('HintPanel', () => {
  it('mặc định thu gọn: chỉ có nút 💡, không gọi API', () => {
    const { button } = setup()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: /quân sư/i })).not.toBeInTheDocument()
    expect(postHintMock).not.toHaveBeenCalled()
  })

  it('bấm 💡: gọi postHint đúng input, hiện gợi ý + lý do', async () => {
    postHintMock.mockResolvedValue({ suggestion: 'Con xin lỗi mẹ', why: 'Nhận lỗi trước đã.' })
    const { button } = setup()
    await userEvent.click(button)
    expect(postHintMock).toHaveBeenCalledWith({ scenarioId: 's1', history, score: 30 })
    const card = await screen.findByRole('region', { name: /quân sư/i })
    expect(card).toHaveTextContent('Con xin lỗi mẹ')
    expect(card).toHaveTextContent('Nhận lỗi trước đã.')
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })

  it('đang chờ: có trạng thái loading', async () => {
    postHintMock.mockReturnValue(new Promise(() => {}))
    const { button } = setup()
    await userEvent.click(button)
    expect(screen.getByRole('status')).toHaveTextContent(/quân sư đang nghĩ/i)
  })

  it('"Dùng câu này": gọi onUse(suggestion) rồi đóng card (không tự gửi)', async () => {
    postHintMock.mockResolvedValue({ suggestion: 'Con xin lỗi mẹ', why: 'w' })
    const { onUse, button } = setup()
    await userEvent.click(button)
    await userEvent.click(await screen.findByRole('button', { name: /dùng câu này/i }))
    expect(onUse).toHaveBeenCalledWith('Con xin lỗi mẹ')
    expect(screen.queryByRole('region', { name: /quân sư/i })).not.toBeInTheDocument()
  })

  it('ván do server giữ: chỉ gửi gameId; hỏi quá nhanh thì nói rõ phải chờ', async () => {
    postHintMock.mockRejectedValueOnce(new ApiRequestError(429, 'Bạn nhắn nhanh quá, chờ 12 giây nhé'))
    render(<HintPanel scenarioId="s1" gameId="g1" history={history} score={30} onUse={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /hỏi quân sư/i }))
    expect(postHintMock).toHaveBeenCalledWith({ gameId: 'g1' })
    expect(await screen.findByRole('alert')).toHaveTextContent('chờ 12 giây')
  })

  it('lỗi: thông báo và Thử lại', async () => {
    postHintMock
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce({ suggestion: 'Câu mới', why: 'w' })
    const { button } = setup()
    await userEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent(/quân sư đang bận/i)
    await userEvent.click(screen.getByRole('button', { name: /thử lại/i }))
    expect(await screen.findByText(/Câu mới/)).toBeInTheDocument()
  })

  it('bấm 💡 lần nữa thì đóng card', async () => {
    postHintMock.mockResolvedValue({ suggestion: 'A', why: 'w' })
    const { button } = setup()
    await userEvent.click(button)
    await screen.findByText(/“A”/)
    await userEvent.click(button)
    expect(screen.queryByText(/“A”/)).not.toBeInTheDocument()
  })

  it('disabled (đang chờ AI) thì nút bị khoá', () => {
    const { button } = setup(true)
    expect(button).toBeDisabled()
  })
})
