// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalNode, RehearsalState, RehearsalTreeResponse, RehearsalTurnResponse } from '../../../shared/contract'
import { findScenario } from '../../../shared/scenarios'
import { ApiRequestError } from '../../lib/apiError'
import { privacyVault } from '../../lib/privacyVault'
import { getAutopsy } from '../../lib/labApi'
import { forkRehearsal, getRehearsalTree, postRehearsalTurn } from '../../lib/rehearsalApi'
import RehearsalScreen from './RehearsalScreen'

vi.mock('../../lib/rehearsalApi', () => ({ postRehearsalTurn: vi.fn(), forkRehearsal: vi.fn(), getRehearsalTree: vi.fn() }))
vi.mock('../../lib/labApi', () => ({ getAutopsy: vi.fn(), createNote: vi.fn() }))
const autopsyMock = vi.mocked(getAutopsy)
const turnMock = vi.mocked(postRehearsalTurn)
const forkMock = vi.mocked(forkRehearsal)
const treeMock = vi.mocked(getRehearsalTree)

const fast = { seenMs: 0, typingMs: () => 0 }

const guest: RehearsalState = {
  token: 't0',
  memory: [{ role: 'partner', text: 'Có gì thì nói đi.' }],
  scenarioId: 'custom',
  partnerName: 'Lan',
  avatar: '🌸',
  chatLang: 'vi',
  mode: 'ranked',
  goalType: 'apology',
  channel: 'chat',
  difficulty: 'medium',
  score: 30,
  emotion: 'angry',
  patience: 10,
  patienceMax: 12,
  turnIndex: 0,
  status: 'playing',
  isEphemeral: true,
}

const reply = (over: Partial<RehearsalTurnResponse> = {}): RehearsalTurnResponse => ({
  ...guest,
  token: 't1',
  memory: [{ role: 'partner', text: 'x' }],
  reply: '[mock] Thôi được.\n[mock] Nói tiếp đi...',
  bubbles: [
    { text: '[mock] Thôi được.', delayMs: 0 },
    { text: '[mock] Nói tiếp đi...', delayMs: 0 },
  ],
  delta: 19,
  score: 49,
  emotion: 'sulky',
  patience: 10,
  turnIndex: 1,
  reasonCodes: ['RESPONSIBILITY_HIGH'],
  ...over,
})

const bad = (over: Partial<RehearsalTurnResponse> = {}) =>
  reply({ reply: '[mock] Nói vậy mà nghe được à?', bubbles: [{ text: '[mock] Nói vậy mà nghe được à?', delayMs: 0 }], delta: -5, score: 25, emotion: 'angry', reasonCodes: ['MINIMIZE'], ...over })

const setup = (state: RehearsalState = guest) => {
  const onBack = vi.fn()
  render(<RehearsalScreen start={{ state, opening: 'Có gì thì nói đi.' }} onBack={onBack} pacing={fast} />)
  return { input: screen.getByRole('textbox', { name: /tin nhắn/i }), onBack }
}
const say = (text: string) => userEvent.type(screen.getByRole('textbox', { name: /tin nhắn/i }), `${text}{Enter}`)
const score = () => screen.getByRole('progressbar', { name: /điểm tha thứ/i })

beforeEach(async () => {
  await privacyVault.clear()
  turnMock.mockReset()
  forkMock.mockReset()
  treeMock.mockReset()
  autopsyMock.mockReset()
})

describe('RehearsalScreen', () => {
  it('đầu màn: tên, avatar, câu mở đầu, kiên nhẫn ở chế độ Thử thách', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Lan' })).toBeInTheDocument()
    expect(screen.getByText('🌸')).toBeInTheDocument()
    expect(screen.getByText('Có gì thì nói đi.')).toBeInTheDocument()
    expect(screen.getByText('Kiên nhẫn 10/12')).toBeInTheDocument()
    expect(screen.getByText('Kiên nhẫn còn 10 trên 12')).toBeInTheDocument()
  })

  it('R3 (F78): kịch bản có sẵn hiện bối cảnh ở cả hai kênh và hai ngôn ngữ; nhân vật tự tạo thì không có', () => {
    for (const channel of ['chat', 'email'] as const) {
      for (const chatLang of ['vi', 'en'] as const) {
        const { unmount } = render(<RehearsalScreen start={{ state: { ...guest, scenarioId: 'me-diem-thap', channel, chatLang }, opening: 'Alo' }} onBack={() => {}} pacing={fast} />)
        expect(screen.getByText(findScenario('me-diem-thap', chatLang)!.situation)).toHaveAttribute('lang', chatLang)
        unmount()
      }
    }
    setup()
    expect(within(screen.getByRole('list', { name: 'Cuộc trò chuyện' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('chế độ Tự do không có kiên nhẫn, không có giới hạn lượt', () => {
    setup({ ...guest, mode: 'unlimited', patience: null, patienceMax: null })
    expect(screen.queryByText(/kiên nhẫn/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Lượt \d+\/10$/)).not.toBeInTheDocument()
    expect(screen.getByText('Tự do · đã nhắn 0 lượt')).toBeInTheDocument()
  })

  it('gửi tin: hiện từng bong bóng, điểm và chip lý do; gửi lại token và trí nhớ', async () => {
    turnMock.mockResolvedValue(reply())
    setup()
    await say('Mình xin lỗi')
    expect(await screen.findByText('[mock] Nói tiếp đi...')).toBeInTheDocument()
    expect(screen.getByText('[mock] Thôi được.')).toBeInTheDocument()
    expect(score()).toHaveAttribute('aria-valuenow', '49')
    expect(screen.getByText('+19')).toBeInTheDocument()
    expect(screen.getByText('✓ Nhận lỗi cụ thể')).toBeInTheDocument()
    expect(turnMock).toHaveBeenCalledWith({ token: 't0', memory: guest.memory, message: 'Mình xin lỗi', turnIndex: 0 })
    await say('Mình sẽ nhắn sớm hơn')
    expect(turnMock.mock.calls[1][0]).toMatchObject({ token: 't1', turnIndex: 1 })
  })

  it('bảng hỗ trợ khi khủng hoảng: tin không vào cuộc chat, ô nhập khoá', async () => {
    turnMock.mockResolvedValue(
      reply({ reply: 'x', bubbles: [], delta: 0, score: 30, reasonCodes: ['SAFETY_CRISIS'], safety: { kind: 'self_harm', title: 'Mình ở đây', message: 'Bạn không một mình.', hotlines: [{ label: 'Cấp cứu', number: '115' }] } }),
    )
    const { input } = setup()
    await say('câu khủng hoảng')
    expect(await screen.findByRole('heading', { name: /mình ở đây/i })).toBeInTheDocument()
    expect(screen.queryByText('câu khủng hoảng')).not.toBeInTheDocument()
    expect(input).toBeDisabled()
  })

  it.each([
    [new ApiRequestError(429, 'Bạn nhắn nhanh quá, chờ 20 giây nhé'), 'Bạn nhắn nhanh quá, chờ 20 giây nhé'],
    [new ApiRequestError(502, 'lỗi thô'), 'Nhân vật đang bận suy nghĩ, thử lại nhé'],
    [new ApiRequestError(409, 'Phiên đã có lượt mới ở nơi khác'), 'Phiên đã có lượt mới ở nơi khác'],
  ])('lỗi %s: báo nhẹ nhàng và giữ câu đã gõ', async (err, text) => {
    turnMock.mockRejectedValue(err)
    const { input } = setup()
    await say('Mình xin lỗi')
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(input).toHaveValue('Mình xin lỗi')
    expect(screen.queryByText('Đã xem')).not.toBeInTheDocument()
  })

  it('hết phiên: báo kết quả và lộ điều thầm mong', async () => {
    turnMock.mockResolvedValue(bad({ status: 'lost', patience: 0, secretWish: 'Muốn được hỏi han trước' }))
    const { input } = setup()
    await say('thôi mà')
    expect(await screen.findByRole('heading', { name: /lần này lan chưa nguôi/i })).toBeInTheDocument()
    expect(screen.getByText(/muốn được hỏi han trước/i)).toBeInTheDocument()
    expect(input).toBeDisabled()
  })

  it('W4: phiên không lưu được chép vào kho trên máy sau mỗi lượt (không chép token)', async () => {
    turnMock.mockResolvedValue(reply())
    setup()
    await say('Mình xin lỗi')
    await screen.findByText('[mock] Nói tiếp đi...')
    await vi.waitFor(async () => expect(await privacyVault.list()).toHaveLength(1))
    const [entry] = await privacyVault.list()
    expect(entry).toMatchObject({
      partnerName: 'Lan',
      opening: 'Có gì thì nói đi.',
      score: 49,
      turns: [{ user: 'Mình xin lỗi', replies: ['[mock] Thôi được.', '[mock] Nói tiếp đi...'], reasonCodes: ['RESPONSIBILITY_HIGH'] }],
    })
    expect(JSON.stringify(entry)).not.toContain('t1') // không có token
    expect(entry).not.toHaveProperty('memory')
  })

  it('W4: phiên có lưu vào tài khoản thì không chép vào kho trên máy', async () => {
    turnMock.mockResolvedValue(reply({ sessionId: 's1', token: undefined, memory: undefined, isEphemeral: false }))
    setup({ ...guest, sessionId: 's1', token: undefined, memory: undefined, isEphemeral: false })
    await say('Mình xin lỗi')
    await screen.findByText('[mock] Nói tiếp đi...')
    expect(await privacyVault.list()).toEqual([])
  })

  it('W4: bị block (câu quá đáng) thì khung nhập thành thanh khoá, "Thử câu khác" vẫn mở lại được', async () => {
    turnMock.mockResolvedValue(
      bad({ reply: '[mock] Block.', bubbles: [{ text: '[mock] Block.', delayMs: 0 }], status: 'lost', score: 0, emotion: 'furious', reasonCodes: ['CONTEMPT', 'INSTANT_BLOCK'] }),
    )
    setup()
    await say('đồ điên')
    expect(await screen.findByText('Bạn không thể nhắn tin cho người này')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /tin nhắn/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Thử câu khác thay cho: đồ điên' }))
    expect(screen.queryByText('Bạn không thể nhắn tin cho người này')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /tin nhắn/i })).toHaveValue('đồ điên')
  })

  it('W4: hết kiên nhẫn không phải bị block, khung nhập chỉ bị khoá như cũ', async () => {
    turnMock.mockResolvedValue(bad({ status: 'lost', patience: 0 }))
    setup()
    await say('thôi mà')
    await screen.findByRole('heading', { name: /lần này lan chưa nguôi/i })
    expect(screen.queryByText('Bạn không thể nhắn tin cho người này')).not.toBeInTheDocument()
  })

  it('phiên không lưu: "Thử câu khác" dùng lại token của lượt đó, rồi so sánh được hai nhánh', async () => {
    turnMock.mockResolvedValueOnce(bad()).mockResolvedValueOnce(reply({ token: 't2', turnIndex: 2 })).mockResolvedValueOnce(reply({ token: 't9' }))
    setup()
    await say('thôi mà')
    await screen.findByText('[mock] Nói vậy mà nghe được à?')
    await say('Mình xin lỗi')
    await screen.findByText('[mock] Nói tiếp đi...')

    await userEvent.click(screen.getByRole('button', { name: 'Thử câu khác thay cho: thôi mà' }))
    expect(screen.queryByText('[mock] Nói vậy mà nghe được à?')).not.toBeInTheDocument()
    expect(screen.queryByText('Mình xin lỗi')).not.toBeInTheDocument()
    expect(score()).toHaveAttribute('aria-valuenow', '30')
    const input = screen.getByRole('textbox', { name: /tin nhắn/i })
    expect(input).toHaveValue('thôi mà') // giữ câu cũ để sửa

    await userEvent.clear(input)
    await say('Mình xin lỗi vì trả lời muộn')
    await screen.findByText('[mock] Thôi được.')
    expect(turnMock.mock.calls[2][0]).toEqual({ token: 't0', memory: guest.memory, message: 'Mình xin lỗi vì trả lời muộn', turnIndex: 0 })
    expect(forkMock).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'So sánh hai nhánh' }))
    const sheet = await screen.findByRole('dialog', { name: 'So sánh hai cách nói' })
    expect(within(sheet).getByRole('region', { name: 'Câu cũ' })).toHaveTextContent('thôi mà')
    expect(within(sheet).getByRole('region', { name: 'Câu cũ' })).toHaveTextContent('−5 điểm')
    expect(within(sheet).getByRole('region', { name: 'Câu cũ' })).toHaveTextContent('✗ Coi nhẹ chuyện')
    expect(within(sheet).getByRole('region', { name: 'Câu mới' })).toHaveTextContent('Mình xin lỗi vì trả lời muộn')
    expect(within(sheet).getByRole('region', { name: 'Câu mới' })).toHaveTextContent('[mock] Thôi được.')
    expect(sheet).toHaveTextContent('Câu mới được hơn câu cũ 24 điểm.')
    await userEvent.click(within(within(sheet).getByRole('region', { name: 'Câu cũ' })).getByRole('button', { name: 'Dùng làm nháp' }))
    expect(screen.getByLabelText('Tin bạn định gửi')).toHaveValue('thôi mà')

    // Lỡ đóng Sheet thì mở lại vẫn còn chữ đã sửa
    await userEvent.type(screen.getByLabelText('Tin bạn định gửi'), ', mình sai')
    await userEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByLabelText('Tin bạn định gửi')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'So sánh hai nhánh' }))
    const again = await screen.findByRole('dialog', { name: 'So sánh hai cách nói' })
    await userEvent.click(within(within(again).getByRole('region', { name: 'Câu cũ' })).getByRole('button', { name: 'Dùng làm nháp' }))
    expect(screen.getByLabelText('Tin bạn định gửi')).toHaveValue('thôi mà, mình sai')
  })

  describe('phiên có lưu', () => {
    const saved: RehearsalState = { ...guest, token: undefined, memory: undefined, sessionId: 's1', isEphemeral: false }
    const node = (id: string, parentId: string | null, role: 'user' | 'partner', turnIndex: number, text: string, over: Partial<RehearsalNode> = {}): RehearsalNode => ({
      id, parentId, role, turnIndex, text, delta: 0, score: 30, patience: 10, reasonCodes: [], ...over,
    })
    const oldBranch = [
      node('o', null, 'partner', 0, 'Có gì thì nói đi.'),
      node('u1', 'o', 'user', 1, 'thôi mà'),
      node('p1', 'u1', 'partner', 1, '[mock] Nói vậy mà nghe được à?', { delta: -5, score: 25, reasonCodes: ['MINIMIZE'] }),
    ]

    it('rẽ nhánh gọi server với id tin, lùi cuộc chat, lượt sau gửi turnIndex của chỗ rẽ; so sánh đọc từ cây', async () => {
      turnMock
        .mockResolvedValueOnce(bad({ sessionId: 's1', token: undefined, memory: undefined, userNodeId: 'u1', partnerNodeId: 'p1' }))
        .mockResolvedValueOnce(reply({ sessionId: 's1', token: undefined, memory: undefined, userNodeId: 'u2', partnerNodeId: 'p2' }))
      const forked: RehearsalTreeResponse = { state: { ...saved, turnIndex: 0 }, nodes: oldBranch, activeNodeId: 'o' }
      forkMock.mockResolvedValue(forked)
      const after: RehearsalTreeResponse = {
        state: { ...saved, turnIndex: 1, score: 49 },
        nodes: [
          ...oldBranch,
          node('u2', 'o', 'user', 1, 'Mình xin lỗi'),
          node('p2', 'u2', 'partner', 1, '[mock] Thôi được.\n[mock] Nói tiếp đi...', { delta: 19, score: 49, reasonCodes: ['RESPONSIBILITY_HIGH'] }),
        ],
        activeNodeId: 'p2',
      }
      treeMock.mockResolvedValue(after)

      setup(saved)
      await say('thôi mà')
      await screen.findByText('[mock] Nói vậy mà nghe được à?')
      expect(turnMock.mock.calls[0][0]).toEqual({ sessionId: 's1', message: 'thôi mà', turnIndex: 0 })

      await userEvent.click(screen.getByRole('button', { name: 'Thử câu khác thay cho: thôi mà' }))
      expect(forkMock).toHaveBeenCalledWith('s1', { nodeId: 'u1' })
      expect(screen.queryByText('[mock] Nói vậy mà nghe được à?')).not.toBeInTheDocument()

      const input = screen.getByRole('textbox', { name: /tin nhắn/i })
      await userEvent.clear(input)
      await say('Mình xin lỗi')
      await screen.findByText('[mock] Nói tiếp đi...')
      expect(turnMock.mock.calls[1][0]).toEqual({ sessionId: 's1', message: 'Mình xin lỗi', turnIndex: 0 })

      await userEvent.click(screen.getByRole('button', { name: 'So sánh hai nhánh' }))
      const sheet = await screen.findByRole('dialog', { name: 'So sánh hai cách nói' })
      expect(await within(sheet).findByRole('region', { name: 'Câu cũ' })).toHaveTextContent('thôi mà')
      expect(within(sheet).getByRole('region', { name: 'Câu mới' })).toHaveTextContent('Mình xin lỗi')
      expect(treeMock).toHaveBeenCalledWith('s1')
    })

    it('lượt không có id nút: đọc cây để tìm đúng tin trước khi rẽ', async () => {
      turnMock.mockResolvedValueOnce(bad({ sessionId: 's1', token: undefined, memory: undefined }))
      treeMock.mockResolvedValue({ state: { ...saved, turnIndex: 1 }, nodes: oldBranch, activeNodeId: 'p1' })
      forkMock.mockResolvedValue({ state: saved, nodes: oldBranch, activeNodeId: 'o' })
      setup(saved)
      await say('thôi mà')
      await screen.findByText('[mock] Nói vậy mà nghe được à?')
      await userEvent.click(screen.getByRole('button', { name: 'Thử câu khác thay cho: thôi mà' }))
      expect(forkMock).toHaveBeenCalledWith('s1', { nodeId: 'u1' })
    })
  })

  describe('kênh email', () => {
    const email: RehearsalState = { ...guest, channel: 'email', patience: 3, patienceMax: 3 }
    const body = 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.'
    const letter = (over: Partial<RehearsalTurnResponse> = {}) =>
      reply({
        channel: 'email',
        patience: 2,
        patienceMax: 3,
        reply: '[mock] Anh đọc thư rồi.\n\nĐể anh nghĩ thêm.',
        bubbles: [{ text: '[mock] Anh đọc thư rồi.\n\nĐể anh nghĩ thêm.', delayMs: 0 }],
        delta: 45,
        score: 75,
        emotion: 'softening',
        reasonCodes: ['RESPONSIBILITY_HIGH', 'EMAIL_SUBJECT_CLEAR'],
        replySubject: 'Re: Em xin lỗi chuyện tối qua',
        xray: [{ start: body.indexOf('Nhưng'), end: body.length, paragraph: 1, tone: 'red', kind: 'blame', fix: 'Lần sau em tự đặt nhắc.', source: 'code' }],
        ...over,
      })
    const setupEmail = (state: RehearsalState = email) => {
      render(<RehearsalScreen start={{ state, opening: 'Anh đợi thư của em.' }} onBack={vi.fn()} pacing={fast} />)
      return { subject: screen.getByLabelText('Tiêu đề'), body: screen.getByLabelText('Nội dung thư') }
    }
    const write = async (subjectText: string, bodyText: string) => {
      const subject = screen.getByLabelText('Tiêu đề')
      await userEvent.clear(subject)
      if (subjectText) await userEvent.type(subject, subjectText)
      await userEvent.type(screen.getByLabelText('Nội dung thư'), bodyText)
      await userEvent.click(screen.getByRole('button', { name: 'Gửi thư' }))
    }

    it('cột thư rộng hơn, thư mở đầu là một lá thư, đếm số bức thư còn lại', () => {
      setupEmail()
      expect(screen.getByRole('article', { name: 'Thư của Lan: Thư mở đầu' })).toHaveTextContent('Anh đợi thư của em.')
      expect(screen.getByText('Còn 3/3 bức thư')).toBeInTheDocument()
      expect(screen.getByText('Còn 3 trên 3 bức thư')).toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: /tin nhắn/i })).not.toBeInTheDocument()
    })

    it('gửi thư: tiêu đề + thân thư nhiều đoạn; thư trả lời có tiêu đề Re:, tiêu đề lượt sau điền sẵn', async () => {
      turnMock.mockResolvedValue(letter())
      setupEmail()
      await write('Em xin lỗi chuyện tối qua', 'Em xin lỗi vì tối qua về muộn mà không báo.{Enter}{Enter}Nhưng mà anh cũng có lỗi vì không nhắc em.')
      const answer = await screen.findByRole('article', { name: 'Thư của Lan: Re: Em xin lỗi chuyện tối qua' })
      expect(answer.querySelector('p.whitespace-pre-wrap')?.textContent).toBe('[mock] Anh đọc thư rồi.\n\nĐể anh nghĩ thêm.')
      expect(turnMock).toHaveBeenCalledWith({ token: 't0', memory: guest.memory, message: body, subject: 'Em xin lỗi chuyện tối qua', turnIndex: 0 })
      expect(screen.getByText('✓ Tiêu đề thư rõ ràng')).toBeInTheDocument()
      expect(score()).toHaveAttribute('aria-valuenow', '75')
      expect(screen.getByText('Còn 2/3 bức thư')).toBeInTheDocument()
      expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Re: Em xin lỗi chuyện tối qua')
      expect(screen.getByLabelText('Nội dung thư')).toHaveValue('')
    })

    it('thư đã gửi được soi từng câu: câu đỏ ở đoạn 2 mở bảng giải thích, có chú thích ba màu', async () => {
      turnMock.mockResolvedValue(letter())
      setupEmail()
      await write('Em xin lỗi chuyện tối qua', 'Em xin lỗi vì tối qua về muộn mà không báo.{Enter}{Enter}Nhưng mà anh cũng có lỗi vì không nhắc em.')
      // thư của mình hiện ngay khi gửi, phần soi câu tới cùng câu trả lời. Thẻ thư được vẽ lại khi soi câu tới,
      // nên phải tìm lại thẻ mỗi lần chờ: giữ thẻ cũ thì máy chậm sẽ chờ trên một nút đã bị gỡ khỏi trang.
      const myLetter = () => screen.getByRole('article', { name: 'Thư của bạn: Em xin lỗi chuyện tối qua' })
      await vi.waitFor(() => expect(myLetter()).toHaveTextContent('Đỏ: dễ gây phật ý'))
      const mine = myLetter()
      await userEvent.click(within(mine).getByRole('button', { name: /^Đỏ, đổ lỗi cho người kia: Nhưng mà anh cũng có lỗi/ }))
      const sheet = screen.getByRole('dialog', { name: 'Soi câu này' })
      expect(sheet).toHaveTextContent('Lần sau em tự đặt nhắc.')
    })

    it('lỗi khi gửi: giữ cả tiêu đề và thân thư', async () => {
      turnMock.mockRejectedValue(new ApiRequestError(429, 'Hôm nay bạn đã tập hết lượt'))
      setupEmail()
      await write('Xin lỗi anh', 'Em xin lỗi.')
      expect(await screen.findByRole('alert')).toHaveTextContent('Hôm nay bạn đã tập hết lượt')
      expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Xin lỗi anh')
      expect(screen.getByLabelText('Nội dung thư')).toHaveValue('Em xin lỗi.')
    })

    it('thư thứ hai thắng: báo kết quả, ô soạn thư khoá', async () => {
      turnMock.mockResolvedValueOnce(letter()).mockResolvedValueOnce(letter({ token: 't2', turnIndex: 2, score: 100, emotion: 'happy', status: 'won', replySubject: 'Re: Re: Em xin lỗi chuyện tối qua' }))
      setupEmail()
      await write('Em xin lỗi chuyện tối qua', 'Em xin lỗi.')
      await screen.findByRole('article', { name: /^Thư của Lan: Re:/ })
      await userEvent.type(screen.getByLabelText('Nội dung thư'), 'Em xin lỗi, mai em đón anh lúc 6 giờ.')
      await userEvent.click(screen.getByRole('button', { name: 'Gửi thư' }))
      expect(await screen.findByRole('heading', { name: /lan đã nguôi rồi/i })).toBeInTheDocument()
      expect(turnMock.mock.calls[1][0]).toMatchObject({ token: 't1', subject: 'Re: Em xin lỗi chuyện tối qua', turnIndex: 1 })
      expect(screen.getByLabelText('Nội dung thư')).toBeDisabled()
    })

    it('"Thử câu khác" ở thư: lùi lại, trả cả tiêu đề và thân thư cũ để sửa', async () => {
      turnMock.mockResolvedValueOnce(letter({ delta: -10, score: 20, reasonCodes: ['MINIMIZE'] }))
      setupEmail()
      await write('Chuyện tối qua', 'thôi mà có gì đâu')
      await screen.findByRole('article', { name: /^Thư của Lan: Re:/ })
      await userEvent.click(screen.getByRole('button', { name: 'Thử câu khác thay cho thư: Chuyện tối qua' }))
      expect(screen.queryByRole('article', { name: /^Thư của Lan: Re:/ })).not.toBeInTheDocument()
      expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Chuyện tối qua')
      expect(screen.getByLabelText('Nội dung thư')).toHaveValue('thôi mà có gì đâu')
      expect(score()).toHaveAttribute('aria-valuenow', '30')
    })

    it('mở lại phiên có lưu: X-Ray và tiêu đề đọc từ cây', () => {
      render(
        <RehearsalScreen
          start={{
            state: { ...email, sessionId: 's1', token: undefined, memory: undefined, isEphemeral: false, turnIndex: 1 },
            opening: 'Anh đợi thư của em.',
            turns: [
              {
                user: body,
                userNodeId: 'u1',
                subject: 'Em xin lỗi chuyện tối qua',
                replySubject: 'Re: Em xin lỗi chuyện tối qua',
                xray: letter().xray,
                replies: ['[mock] Anh đọc thư rồi.'],
                delta: 45,
                reasonCodes: [],
                score: 75,
                patience: 2,
              },
            ],
          }}
          onBack={vi.fn()}
          pacing={fast}
        />,
      )
      expect(screen.getByRole('button', { name: /^Đỏ, đổ lỗi/ })).toBeInTheDocument()
      expect(screen.getByRole('article', { name: 'Thư của Lan: Re: Em xin lỗi chuyện tối qua' })).toBeInTheDocument()
    })
  })

  describe('phân tích sau trận (W4)', () => {
    const autopsy = {
      turns: [
        { index: 0, text: 'thôi mà', verdict: 'bad' as const, principle: 'gottman' as const, why: '[mock] coi nhẹ', rewrite: '[mock] Viết lại: xin lỗi em', reasonCodes: ['MINIMIZE' as const] },
      ],
      keyLesson: '[mock] Bài học chính',
      isPartial: false,
    }
    const openTools = () => userEvent.click(screen.getByRole('button', { name: 'Công cụ tập' }))

    it('chưa nhắn câu nào thì công cụ phân tích bị khoá và nói rõ vì sao', async () => {
      setup()
      await openTools()
      const tools = screen.getByRole('dialog', { name: 'Công cụ tập' })
      expect(within(tools).getByRole('button', { name: /Phân tích từng câu/ })).toBeDisabled()
      expect(tools).toHaveTextContent('Nhắn ít nhất một câu rồi mới phân tích được')
    })

    it('phiên không lưu: gửi các tin của nhánh đang hiện kèm mã lý do và delta, bỏ câu của nhánh cũ', async () => {
      turnMock.mockResolvedValueOnce(bad()).mockResolvedValueOnce(reply({ token: 't2', turnIndex: 2 })).mockResolvedValueOnce(reply({ token: 't3', turnIndex: 2, delta: 25 }))
      autopsyMock.mockResolvedValue(autopsy)
      setup()
      await say('thôi mà')
      await screen.findByText('[mock] Nói vậy mà nghe được à?')
      await say('Mình xin lỗi')
      await screen.findByText('[mock] Nói tiếp đi...')
      await userEvent.click(screen.getByRole('button', { name: 'Thử câu khác thay cho: Mình xin lỗi' }))
      const input = screen.getByRole('textbox', { name: /tin nhắn/i })
      await userEvent.clear(input)
      await say('Mình xin lỗi vì trả lời muộn')
      await screen.findByText('[mock] Nói tiếp đi...')

      await openTools()
      await userEvent.click(within(screen.getByRole('dialog', { name: 'Công cụ tập' })).getByRole('button', { name: /Phân tích từng câu/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Phân tích sau trận' })
      expect(autopsyMock).toHaveBeenCalledWith({
        turns: [
          { text: 'thôi mà', reasonCodes: ['MINIMIZE'], delta: -5 },
          { text: 'Mình xin lỗi vì trả lời muộn', reasonCodes: ['RESPONSIBILITY_HIGH'], delta: 25 },
        ],
        partnerName: 'Lan',
        goalType: 'apology',
        chatLang: 'vi',
        channel: 'chat',
      })
      expect(await within(sheet).findByText('[mock] Bài học chính')).toBeInTheDocument()
      expect(within(sheet).getByText('[mock] Viết lại: xin lỗi em')).toBeInTheDocument()
      expect(within(sheet).queryByRole('button', { name: /Lưu vào sổ tay/ })).not.toBeInTheDocument() // khách
    })

    it('hết phiên có lưu: nút chính "Xem phân tích từng câu" gửi sessionId, người đã đăng nhập lưu được', async () => {
      const saved: RehearsalState = { ...guest, token: undefined, memory: undefined, sessionId: 's1', isEphemeral: false, dossierId: 'd1' }
      turnMock.mockResolvedValue(bad({ sessionId: 's1', token: undefined, memory: undefined, dossierId: 'd1', status: 'lost', patience: 0 }))
      autopsyMock.mockResolvedValue(autopsy)
      render(<RehearsalScreen start={{ state: saved, opening: 'Có gì thì nói đi.' }} onBack={() => {}} pacing={fast} isLoggedIn />)
      await say('thôi mà')
      await screen.findByRole('heading', { name: /lần này lan chưa nguôi/i })
      await userEvent.click(screen.getByRole('button', { name: 'Xem phân tích từng câu' }))
      expect(autopsyMock).toHaveBeenCalledWith({ sessionId: 's1', partnerName: 'Lan', goalType: 'apology', chatLang: 'vi', channel: 'chat' })
      const sheet = await screen.findByRole('dialog', { name: 'Phân tích sau trận' })
      expect(await within(sheet).findByRole('button', { name: 'Lưu vào sổ tay: câu 1' })).toBeInTheDocument()
    })
  })
})

it('nút Công cụ có chữ, trong thẻ thư đã gửi có nút rẽ nhánh', async () => {
  render(<RehearsalScreen start={{ state: { ...guest, channel: 'email' }, opening: 'Chào.' }} pacing={fast} onBack={() => {}} />)
  expect(screen.getByRole('button', { name: 'Công cụ tập' })).toHaveTextContent('Công cụ')
  turnMock.mockResolvedValueOnce(reply({ channel: 'email', reply: 'Thư hồi âm' }))
  await userEvent.type(screen.getByRole('textbox', { name: /nội dung/i }), 'Xin lỗi')
  await userEvent.click(screen.getByRole('button', { name: /gửi thư/i }))
  const action = await screen.findByRole('button', { name: /Thử câu khác/ })
  expect(action.closest('article footer')).toBeTruthy()
})

it('nói chuyện khó không yêu cầu được tha thứ hoặc làm người kia nguôi giận', () => {
  setup({ ...guest, goalType: 'difficult_talk', status: 'won', score: 100 })
  expect(screen.getByRole('progressbar', { name: 'Điểm giao tiếp' })).toBeInTheDocument()
  expect(screen.getByText('Bạn đã hoàn thành thử thách')).toBeInTheDocument()
  expect(screen.queryByText(/nguôi|tha thứ/i)).not.toBeInTheDocument()
})
