// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalNode, RehearsalState, RehearsalTreeResponse, RehearsalTurnResponse } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { forkRehearsal, getRehearsalTree, postRehearsalTurn } from '../../lib/rehearsalApi'
import RehearsalScreen from './RehearsalScreen'

vi.mock('../../lib/rehearsalApi', () => ({ postRehearsalTurn: vi.fn(), forkRehearsal: vi.fn(), getRehearsalTree: vi.fn() }))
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

beforeEach(() => {
  turnMock.mockReset()
  forkMock.mockReset()
  treeMock.mockReset()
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
})
