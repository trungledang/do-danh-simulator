// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Scenario, TurnResponse } from '../../shared/contract'
import { postHint, postTurn } from '../lib/api'
import { ApiRequestError } from '../lib/apiError'
import { playEffect } from '../lib/feedback'
import { UiLangContext } from '../lib/uiLang'
import ChatScreen from './ChatScreen'

vi.mock('../lib/feedback')

vi.mock('../lib/api', () => ({ postTurn: vi.fn(), postHint: vi.fn() }))
const postTurnMock = vi.mocked(postTurn)
const postHintMock = vi.mocked(postHint)

const scenario: Scenario = {
  id: 'me-diem-thap',
  title: 'Mẹ thấy điểm 3.5 rồi!',
  emoji: '🩴',
  partnerName: 'Mẹ',
  persona: 'p',
  situation: 's',
  opening: 'Con giải thích đi.',
}

const turn = (over: Partial<TurnResponse> = {}): TurnResponse => ({
  reply: 'Ừ, nói tiếp đi.',
  delta: 15,
  emotion: 'sulky',
  score: 45,
  status: 'playing',
  reasons: ['✓ Nhận lỗi cụ thể'],
  ...over,
})

const setup = () => {
  const onFinish = vi.fn()
  const onBack = vi.fn()
  render(
    <ChatScreen scenario={scenario} onFinish={onFinish} onBack={onBack} pacing={{ seenMs: 0, typingMs: () => 0 }} />,
  )
  const input = screen.getByLabelText(/tin nhắn/i)
  const send = screen.getByRole('button', { name: /gửi/i })
  return { onFinish, onBack, input, send }
}

const score = () => screen.getByRole('progressbar', { name: /điểm tha thứ/i })

beforeEach(() => {
  postTurnMock.mockReset()
  vi.mocked(playEffect).mockReset()
  postHintMock.mockReset()
})

describe('ChatScreen', () => {
  it('mở đầu: câu opening của nhân vật, điểm 30, lượt 0/10', () => {
    setup()
    expect(screen.getByText('Con giải thích đi.')).toBeInTheDocument()
    expect(screen.getByText('s')).toBeInTheDocument() // situation ở đầu màn chat
    expect(score()).toHaveAttribute('aria-valuenow', '30')
    expect(screen.getByText('Lượt 0/10')).toBeInTheDocument()
  })

  it('gửi tin: thấy reply, reasons, điểm mới và lượt tăng (lấy từ response)', async () => {
    postTurnMock.mockResolvedValue(turn())
    const { input } = setup()
    await userEvent.type(input, 'Con xin lỗi mẹ{Enter}')
    expect(await screen.findByText('Ừ, nói tiếp đi.')).toBeInTheDocument()
    expect(screen.getByText('Con xin lỗi mẹ')).toBeInTheDocument()
    expect(screen.getByText('✓ Nhận lỗi cụ thể')).toBeInTheDocument()
    expect(score()).toHaveAttribute('aria-valuenow', '45')
    expect(screen.getByText('Lượt 1/10')).toBeInTheDocument()
    expect(screen.getByText('+15')).toBeInTheDocument()
    expect(screen.getByText(/đang dỗi/i)).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(postTurnMock).toHaveBeenCalledWith({
      scenarioId: 'me-diem-thap',
      history: [{ role: 'partner', text: 'Con giải thích đi.' }],
      message: 'Con xin lỗi mẹ',
      score: 30,
    })
  })

  it('lượt 2 gửi kèm history đầy đủ và điểm từ response trước', async () => {
    postTurnMock.mockResolvedValueOnce(turn()).mockResolvedValueOnce(turn({ score: 60 }))
    const { input } = setup()
    await userEvent.type(input, 'Một{Enter}')
    await screen.findByText('Ừ, nói tiếp đi.')
    await userEvent.type(input, 'Hai{Enter}')
    await screen.findByText('Lượt 2/10')
    expect(postTurnMock.mock.calls[1][0]).toMatchObject({
      history: [
        { role: 'partner', text: 'Con giải thích đi.' },
        { role: 'user', text: 'Một' },
        { role: 'partner', text: 'Ừ, nói tiếp đi.' },
      ],
      message: 'Hai',
      score: 45,
    })
  })

  it('đang chờ AI: nút Gửi bị khoá và có bubble đang gõ', async () => {
    let resolve!: (v: TurnResponse) => void
    postTurnMock.mockReturnValue(new Promise((r) => (resolve = r)))
    const { input, send } = setup()
    await userEvent.type(input, 'Con xin lỗi{Enter}')
    expect(send).toBeDisabled()
    expect(screen.getByText('Đã xem')).toBeInTheDocument()
    expect(await screen.findByRole('status')).toHaveTextContent('Mẹ đang gõ…')
    resolve(turn())
    await screen.findByText('Ừ, nói tiếp đi.')
    expect(screen.queryByText('Mẹ đang gõ…')).not.toBeInTheDocument()
    expect(screen.queryByText('Đã xem')).not.toBeInTheDocument()
  })

  it('giữ "đang gõ…" tối thiểu theo pacing dù API trả về ngay', async () => {
    postTurnMock.mockResolvedValue(turn())
    const onFinish = vi.fn()
    render(
      <ChatScreen
        scenario={scenario}
        onFinish={onFinish}
        onBack={() => {}}
        pacing={{ seenMs: 0, typingMs: () => 300 }}
      />,
    )
    await userEvent.type(screen.getByRole('textbox', { name: /tin nhắn/i }), 'Con xin lỗi{Enter}')
    expect(await screen.findByRole('status')).toHaveTextContent('Mẹ đang gõ…')
    await new Promise((r) => setTimeout(r, 150))
    expect(screen.queryByText('Ừ, nói tiếp đi.')).not.toBeInTheDocument()
    expect(await screen.findByText('Ừ, nói tiếp đi.', {}, { timeout: 1000 })).toBeInTheDocument()
  })

  it('cảm xúc lấy từ response, không tự tính theo điểm', async () => {
    postTurnMock.mockResolvedValue(turn({ score: 45, emotion: 'happy' }))
    const { input } = setup()
    await userEvent.type(input, 'Hi{Enter}')
    expect(await screen.findByText(/vui rồi/i)).toBeInTheDocument()
    expect(screen.getByTestId('bar-fill')).toHaveClass('bg-emotion-happy')
  })

  it('nhắn quá nhanh (429): hiện đúng câu của server, không mất lượt, giữ tin đang gõ', async () => {
    postTurnMock.mockRejectedValue(new ApiRequestError(429, 'Bạn nhắn nhanh quá, chờ 12 giây nhé'))
    const { input } = setup()
    await userEvent.type(input, 'Con xin lỗi{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('chờ 12 giây')
    expect(screen.getByText('Lượt 0/10')).toBeInTheDocument()
    expect(input).toHaveValue('Con xin lỗi')
  })

  it('API lỗi: toast, lượt và điểm giữ nguyên, tin nhắn còn trong ô nhập', async () => {
    postTurnMock.mockRejectedValue(new Error('AI lỗi'))
    const { input } = setup()
    await userEvent.type(input, 'Con xin lỗi{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(/đang bận suy nghĩ, thử lại nhé/i)
    expect(screen.getByText('Lượt 0/10')).toBeInTheDocument()
    expect(score()).toHaveAttribute('aria-valuenow', '30')
    expect(input).toHaveValue('Con xin lỗi')
    expect(screen.queryByText('Con xin lỗi', { selector: 'p' })).not.toBeInTheDocument()
  })

  it('tin rỗng hoặc chỉ khoảng trắng: nút Gửi bị khoá, Enter không gửi', async () => {
    const { input, send } = setup()
    expect(send).toBeDisabled()
    await userEvent.type(input, '   {Enter}')
    expect(send).toBeDisabled()
    expect(postTurnMock).not.toHaveBeenCalled()
  })

  it('đếm ký tự và chặn quá 500', async () => {
    const { input } = setup()
    expect(input).toHaveAttribute('maxLength', '500')
    await userEvent.type(input, 'abc')
    expect(screen.getByText('3/500')).toBeInTheDocument()
  })

  it('status khác playing: gọi onFinish với kết quả lấy từ response', async () => {
    postTurnMock.mockResolvedValue(
      turn({ reply: 'Thôi được rồi.', score: 100, status: 'won', emotion: 'happy', secretWish: 'Muốn được hỏi han' }),
    )
    const { input, onFinish } = setup()
    await userEvent.type(input, 'Con thương mẹ{Enter}')
    await vi.waitFor(() =>
      expect(onFinish).toHaveBeenCalledWith({
        status: 'won',
        score: 100,
        turnsUsed: 1,
        lastReply: 'Thôi được rồi.',
        secretWish: 'Muốn được hỏi han',
        reasons: ['✓ Nhận lỗi cụ thể'],
      }),
    )
  })

  it('có tiếng khi gửi, khi được cộng điểm, bị trừ điểm và khi hết ván', async () => {
    postTurnMock
      .mockResolvedValueOnce(turn({ delta: 10 }))
      .mockResolvedValueOnce(turn({ delta: -10 }))
      .mockResolvedValueOnce(turn({ delta: 30, status: 'won' }))
    const { input, onFinish } = setup()
    await userEvent.type(input, 'Một{Enter}')
    await screen.findByText('Lượt 1/10')
    await userEvent.type(input, 'Hai{Enter}')
    await screen.findByText('Lượt 2/10')
    await userEvent.type(input, 'Ba{Enter}')
    await vi.waitFor(() => expect(onFinish).toHaveBeenCalled())
    expect(vi.mocked(playEffect).mock.calls.flat()).toEqual(['send', 'gain', 'send', 'loss', 'send', 'won'])
  })

  it('W4: bị block thì khung nhập thành thanh khoá "Bạn không thể nhắn tin cho người này", rồi mới sang kết quả', async () => {
    postTurnMock.mockResolvedValue(turn({ reply: '[mock] Block.', score: 0, delta: -30, status: 'lost', emotion: 'furious' }))
    const onFinish = vi.fn()
    render(<ChatScreen scenario={scenario} onFinish={onFinish} onBack={vi.fn()} pacing={{ seenMs: 0, typingMs: () => 0, blockedMs: 60_000 }} />)
    await userEvent.type(screen.getByLabelText(/tin nhắn/i), 'đồ điên{Enter}')
    // chờ qua dòng "đang gõ…" (cũng là role status) tới thanh khoá; máy chậm thì findByRole bắt nhầm dòng đang gõ
    await vi.waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Bạn không thể nhắn tin cho người này'))
    expect(screen.queryByLabelText(/tin nhắn/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^gửi$/i })).not.toBeInTheDocument()
    expect(screen.getByText('[mock] Block.')).toBeInTheDocument() // vẫn đọc được tin cuối
    expect(onFinish).not.toHaveBeenCalled() // đang dừng một nhịp
    await userEvent.click(screen.getByRole('button', { name: 'Xem kết quả' }))
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ status: 'lost', score: 0 }))
  })

  it('W4: hết nhịp dừng thì tự sang màn kết quả đúng một lần', async () => {
    postTurnMock.mockResolvedValue(turn({ score: 0, delta: -30, status: 'lost', emotion: 'furious' }))
    const onFinish = vi.fn()
    render(<ChatScreen scenario={scenario} onFinish={onFinish} onBack={vi.fn()} pacing={{ seenMs: 0, typingMs: () => 0, blockedMs: 10 }} />)
    await userEvent.type(screen.getByLabelText(/tin nhắn/i), 'đồ điên{Enter}')
    await vi.waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole('button', { name: 'Xem kết quả' }))
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('W4: ngôn ngữ giao diện English thì chip lý do (theo mã) là tiếng Anh', async () => {
    postTurnMock.mockResolvedValue(turn({ reasonCodes: ['EXCUSE'] }))
    render(
      <UiLangContext value="en">
        <ChatScreen scenario={scenario} onFinish={vi.fn()} onBack={vi.fn()} pacing={{ seenMs: 0, typingMs: () => 0 }} />
      </UiLangContext>,
    )
    await userEvent.type(screen.getByLabelText('Your message'), 'Tại mẹ{Enter}')
    expect(await screen.findByText('✗ Making excuses')).toBeInTheDocument()
  })

  it('nút ← gọi onBack', async () => {
    const { onBack } = setup()
    await userEvent.click(screen.getByRole('button', { name: /quay lại/i }))
    expect(onBack).toHaveBeenCalled()
  })

  it('onFinish gom reasons của MỌI lượt (để màn kết quả tổng kết)', async () => {
    postTurnMock
      .mockResolvedValueOnce(turn({ reasons: ['✓ A', '✗ B'] }))
      .mockResolvedValueOnce(turn({ reasons: ['💡 C'], status: 'won', score: 100 }))
    const { input, onFinish } = setup()
    await userEvent.type(input, 'Một{Enter}')
    await screen.findByText('Lượt 1/10')
    await userEvent.type(input, 'Hai{Enter}')
    await vi.waitFor(() =>
      expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ reasons: ['✓ A', '✗ B', '💡 C'] })),
    )
  })

  it('Quân sư: gửi history hiện tại, "Dùng câu này" điền ô nhập, không gửi, không tính lượt', async () => {
    postHintMock.mockResolvedValue({ suggestion: 'Con xin lỗi mẹ, con sẽ học lại', why: 'Nhận lỗi cụ thể.' })
    const { input } = setup()
    await userEvent.click(screen.getByRole('button', { name: /hỏi quân sư/i }))
    expect(postHintMock).toHaveBeenCalledWith({
      scenarioId: 'me-diem-thap',
      history: [{ role: 'partner', text: 'Con giải thích đi.' }],
      score: 30,
    })
    await userEvent.click(await screen.findByRole('button', { name: /dùng câu này/i }))
    expect(input).toHaveValue('Con xin lỗi mẹ, con sẽ học lại')
    expect(input).toHaveFocus()
    expect(postTurnMock).not.toHaveBeenCalled()
    expect(screen.getByText('Lượt 0/10')).toBeInTheDocument()
  })

  it('v3: nhân vật nhắn nhiều tin thì mỗi tin một bong bóng, lý do hiện sau tin cuối, lịch sử gửi lại vẫn là một lượt', async () => {
    postTurnMock
      .mockResolvedValueOnce(
        turn({ reply: 'Ừ\nNói tiếp đi', bubbles: [{ text: 'Ừ', delayMs: 900 }, { text: 'Nói tiếp đi', delayMs: 1200 }] }),
      )
      .mockResolvedValueOnce(turn())
    const { input } = setup()
    await userEvent.type(input, 'Con xin lỗi mẹ{Enter}')
    const second = await screen.findByText('Nói tiếp đi')
    expect(screen.getByText('Ừ').tagName).toBe('P')
    expect(second.tagName).toBe('P')
    expect(screen.getByText('✓ Nhận lỗi cụ thể')).toBeInTheDocument()
    expect(screen.getByText('Lượt 1/10')).toBeInTheDocument()
    await userEvent.type(input, 'Tối nay con học bù{Enter}')
    await screen.findByText('Lượt 2/10')
    expect(postTurnMock.mock.calls[1][0]).toMatchObject({
      history: [
        { role: 'partner', text: 'Con giải thích đi.' },
        { role: 'user', text: 'Con xin lỗi mẹ' },
        { role: 'partner', text: 'Ừ\nNói tiếp đi' },
      ],
    })
  })

  it('v3: khủng hoảng thì hiện bảng hỗ trợ, không tính lượt, không giữ tin vừa gửi, tập tiếp được', async () => {
    const safety = {
      kind: 'self_harm' as const,
      title: 'Mình tạm dừng nhập vai một chút',
      message: 'Bạn không phải một mình.',
      hotlines: [{ label: 'Tổng đài quốc gia bảo vệ trẻ em', number: '111' }],
    }
    postTurnMock.mockResolvedValueOnce(
      turn({ reply: safety.message, delta: 0, score: 30, reasons: [], reasonCodes: ['SAFETY_CRISIS'], bubbles: [], safety }),
    )
    const { input, send } = setup()
    await userEvent.type(input, 'con không muốn sống nữa{Enter}')
    expect(await screen.findByRole('heading', { name: /tạm dừng nhập vai/i })).toHaveFocus()
    expect(screen.getByRole('link', { name: /111/ })).toHaveAttribute('href', 'tel:111')
    expect(screen.queryByText('con không muốn sống nữa')).not.toBeInTheDocument()
    expect(screen.getByText('Lượt 0/10')).toBeInTheDocument()
    expect(score()).toHaveAttribute('aria-valuenow', '30')
    expect(input).toBeDisabled()
    expect(send).toBeDisabled()
    expect(playEffect).not.toHaveBeenCalledWith('loss')

    await userEvent.click(screen.getByRole('button', { name: 'Mình ổn, tập tiếp' }))
    expect(screen.queryByRole('heading', { name: /tạm dừng nhập vai/i })).not.toBeInTheDocument()
    expect(input).toBeEnabled()
  })
})
