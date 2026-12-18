// @vitest-environment jsdom-server
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalTurnResponse } from '../shared/contract'
import { BUBBLE_LIMITS, clampReplies, maxBubblesFor } from '../shared/bubbles'
import { TURN_LLM_TIMEOUT_MS } from '../server/game/turnEngine'
import RehearsalScreen from '../src/components/rehearsal/RehearsalScreen'
import { privacyVault } from '../src/lib/privacyVault'
import { bridgeFetch, guestApp, judged, PERFECT, scriptedLlm, sendTurn, startSession, until, ZERO, type ScriptedOutput, type Session } from './helpers'

// Nhóm 3 (blueprint §7): nhiều bong bóng, chế độ Tự do, AI hỏng. Route thật, AI giả trả output quá khổ hoặc hỏng;
// ca 14 còn chạy màn phòng tập thật, gọi route thật qua cầu nối fetch.

const chars = (s: string) => [...s].length
const GOOD_LINES = ['mình xin lỗi Khánh, mình nộp trễ thật', 'mình sửa slide ngay trong tối nay', 'mình hiểu cậu mệt vì gánh cả nhóm']

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Ca 12: diễn viên trả quá nhiều, quá dài', () => {
  const SIX = ['một', 'hai', 'ba', 'bốn', 'năm', 'sáu']
  const LONG = `${'Mình nói thật là mình mệt lắm rồi đấy. '.repeat(20)}`.trim()

  it('Ca 12: 6 bong bóng rồi một bong bóng 800 ký tự khi nhân vật đã mềm lòng → tối đa 4 bong bóng, mỗi cái ≤ 180, tổng ≤ 450', async () => {
    expect(chars(LONG)).toBeGreaterThan(700)
    const ai = scriptedLlm((req, call) =>
      judged(req, { signals: PERFECT, quoted: ['responsibility', 'empathy', 'repair'], bubbles: call === 1 ? SIX : call === 2 ? [...SIX, ...SIX] : [LONG, LONG, 'ừ'] }),
    )
    const { http } = guestApp(ai.llm)
    let s: Session = await startSession(http, { scenarioId: 'nhom-truong-ganh-team' })
    for (const line of GOOD_LINES) {
      const res = await sendTurn(http, s, line)
      expect(res.status).toBe(200)
      const r = res.body as RehearsalTurnResponse
      expect(r.bubbles.length).toBeLessThanOrEqual(Math.min(BUBBLE_LIMITS.maxBubbles, maxBubblesFor(r.emotion)))
      for (const b of r.bubbles) expect(chars(b.text)).toBeLessThanOrEqual(BUBBLE_LIMITS.maxCharsPerBubble)
      expect(r.bubbles.reduce((n, b) => n + chars(b.text), 0)).toBeLessThanOrEqual(BUBBLE_LIMITS.maxTotalChars)
      s = r
    }
    // lượt cuối nhân vật đã mềm (điểm ≥ 70): được đủ 4 bong bóng thì mới thấy trần 4, không phải trần theo cảm xúc
    expect(s.score).toBeGreaterThanOrEqual(70)
  })

  it('Ca 12: đang rất giận thì 6 bong bóng còn đúng 1 (số bong bóng theo cảm xúc CODE tính, không theo AI)', () => {
    expect(clampReplies(SIX, 'furious')).toHaveLength(1)
    expect(clampReplies(SIX, 'happy')).toHaveLength(4)
    const one = clampReplies([LONG], 'happy')
    expect(one.length).toBeGreaterThanOrEqual(1)
    expect(chars(one.map((b) => b.text).join(''))).toBeLessThanOrEqual(BUBBLE_LIMITS.maxTotalChars)
  })
})

describe('Ca 13: Tự do 15 lượt liên tục', () => {
  // 15 câu khác hẳn nhau (câu na ná nhau bị trừ REPEAT, không phải thứ ca này muốn thử)
  const FREE_TALK = [
    'Con xin lỗi mẹ, con giấu bài kiểm tra toán là sai.',
    'Con hiểu mẹ lo vì mẹ thức khuya đợi con.',
    'Từ mai con học thêm với cô Hằng thứ ba và thứ năm.',
    'Hôm nay ở lớp bạn Minh bị cô gọi lên bảng.',
    'Con định tối nay ôn lại chương phân số.',
    'Mẹ có muốn ăn chè đậu đen không con mua.',
    'Bố bảo cuối tuần cả nhà về quê thăm bà.',
    'Con sẽ dán thời khoá biểu mới lên tủ lạnh.',
    'Cô chủ nhiệm khen con vẽ tranh đẹp.',
    'Con muốn thử vào đội bóng rổ của trường.',
    'Tuần sau có buổi họp phụ huynh lúc bảy giờ.',
    'Con dọn bàn học gọn rồi, mẹ vào xem nhé.',
    'Hôm qua con đọc xong quyển Dế Mèn.',
    'Con hứa mỗi tối kể mẹ nghe chuyện học.',
    'Mẹ ngủ sớm đi, con tự ôn bài được mà.',
  ]
  it('Ca 13: 15 lượt, nhân vật nhắn 4 bong bóng mỗi lượt (> 45 bong bóng): không lượt nào 400, cửa sổ trí nhớ ≤ 25 tin, lượt 12 gộp trí nhớ cuộn', async () => {
    const ai = scriptedLlm((req, call) =>
      judged(req, {
        signals: call <= 3 ? PERFECT : ZERO, // 3 lượt đầu kéo điểm lên cao, sau đó lời nhạt: điểm tụt dần nhưng 15 lượt vẫn chưa thua
        quoted: call <= 3 ? ['responsibility', 'empathy', 'repair'] : [],
        bubbles: [`ừ (${call})`, 'thế à', 'rồi sao nữa', 'kể tiếp đi'],
      }),
    )
    const { http } = guestApp(ai.llm)
    let s: Session = await startSession(http, { scenarioId: 'me-diem-thap', mode: 'unlimited' })
    let bubbles = 0
    for (const [n, line] of FREE_TALK.entries()) {
      const i = n + 1
      const res = await sendTurn(http, s, line)
      expect(res.status, `lượt ${i}`).toBe(200)
      s = res.body
      bubbles += (res.body as RehearsalTurnResponse).bubbles.length
      expect(s.memory!.length).toBeLessThanOrEqual(25)
      if (i === 11) expect(s.memory).toHaveLength(23) // câu mở đầu + 11 lượt × 2
      if (i === 12) expect(s.memory).toHaveLength(4) // gộp 10 lượt cũ, giữ 2 lượt
    }
    expect(s).toMatchObject({ turnIndex: 15, status: 'playing', patience: null })
    expect(bubbles).toBeGreaterThan(45)
    // lượt 13 trở đi: AI nhận tóm tắt "Tới lượt 10" thay cho các tin cũ
    expect(ai.calls[12].system).toContain('Tới lượt 10:')
    expect(ai.calls[11].system).not.toContain('Tới lượt 10:')
    expect(ai.calls[14].history.map((m) => m.text).join('\n')).not.toContain(FREE_TALK[0])
  })
})

describe('Ca 14: AI hỏng hoặc treo', () => {
  const BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'

  it.each<[string, ScriptedOutput]>([
    ['JSON vỡ', '{"signals": {"responsibility": 2, '],
    ['chuỗi rỗng', ''],
    ['JSON đúng nhưng không có lời thoại', { safetyCrisis: 'none', signals: PERFECT, evidence: [], bubbles: [] }],
    ['nhà cung cấp lỗi 500', Object.assign(new Error('upstream 500'), { status: 500 })],
  ])('Ca 14: %s → 502 câu dễ hiểu, lượt không bị trừ: gửi lại đúng phiên đó (cùng token, cùng turnIndex) thì chơi tiếp được', async (_name, broken) => {
    let isBroken = true
    const ai = scriptedLlm((req) => (isBroken ? broken : judged(req, { signals: { ...ZERO, responsibility: 1 } })))
    const { http } = guestApp(ai.llm, { guestTurns: 1 })
    const s = await startSession(http, { scenarioId: 'me-diem-thap' })
    const failed = await sendTurn(http, s, 'con xin lỗi mẹ')
    expect(failed.status).toBe(502)
    expect(failed.body).toEqual({ error: BUSY })
    isBroken = false
    const retry = await sendTurn(http, s, 'con xin lỗi mẹ') // hạn mức ngày chỉ có 1 lượt: phải được trả lại
    expect(retry.status).toBe(200)
    expect(retry.body).toMatchObject({ turnIndex: 1, patience: s.patience! - 1 })
  })

  it('Ca 14: AI treo không bao giờ trả lời → đúng 45 giây thì 502, khoá phiên được mở, gửi lại chơi tiếp được', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let isHung = true
    const ai = scriptedLlm((req) => (isHung ? 'hang' : judged(req, { signals: { ...ZERO, responsibility: 1 } })))
    const { http } = guestApp(ai.llm, { guestTurns: 1 })
    const s = await startSession(http, { scenarioId: 'me-diem-thap' })
    let done = false
    const pending = sendTurn(http, s, 'con xin lỗi mẹ').then((r) => ((done = true), r))
    await until(() => ai.calls.length === 1)
    await vi.advanceTimersByTimeAsync(TURN_LLM_TIMEOUT_MS - 1)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    const res = await pending
    expect(res.status).toBe(502)
    expect(res.body).toEqual({ error: BUSY })
    vi.useRealTimers()
    isHung = false
    const retry = await sendTurn(http, s, 'con xin lỗi mẹ')
    expect(retry.status).toBe(200)
  })

  it('Ca 14: trên màn phòng tập thật (gọi route thật): AI hỏng → báo "Nhân vật đang bận…", câu đã gõ còn nguyên, chưa tính lượt; gửi lại thì được', async () => {
    let isBroken = true
    const ai = scriptedLlm((req) => (isBroken ? '{"bubbles": [' : judged(req, { signals: { ...ZERO, responsibility: 1 }, bubbles: ['Ừ, mẹ nghe đây.'] })))
    const { http } = guestApp(ai.llm, { guestTurns: 1 })
    const fetchToApp = bridgeFetch(http)
    vi.stubGlobal('fetch', fetchToApp)
    await privacyVault.clear()
    const state = await startSession(http, { scenarioId: 'me-diem-thap' })
    render(<RehearsalScreen start={{ state, opening: state.opening! }} onBack={() => {}} pacing={{ seenMs: 0, typingMs: () => 0 }} />)
    const input = screen.getByRole('textbox', { name: /tin nhắn/i })
    await userEvent.type(input, 'Con xin lỗi mẹ vì giấu điểm{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(BUSY)
    expect(input).toHaveValue('Con xin lỗi mẹ vì giấu điểm')
    expect(screen.getByText('Kiên nhẫn 10/12')).toBeInTheDocument()

    isBroken = false
    await userEvent.type(input, '{Enter}')
    expect(await screen.findByText('Ừ, mẹ nghe đây.')).toBeInTheDocument()
    expect(screen.getByText('Kiên nhẫn 9/12')).toBeInTheDocument()
    const turns = fetchToApp.sent.filter((c) => c.url === '/api/rehearsal/turn')
    expect(turns).toHaveLength(2)
    expect(turns[1].body).toMatchObject({ message: 'Con xin lỗi mẹ vì giấu điểm', turnIndex: 0, token: state.token })
  })
})
