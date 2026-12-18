import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalState, RehearsalTreeResponse, RehearsalTurnResponse } from '../../shared/contract'
import { EMAIL_LIMITS, GAME } from '../../shared/contract'
import { PATIENCE } from '../../shared/rules'
import { createTestApp } from '../account/testHelpers'
import { createApp } from '../app'
import { createMockLlm, type Llm, type LlmRequest } from '../llm'
import { hashWindow, signToken, TOKEN_TTL_MS } from './token'

// Phiên tập W3 (F56): kênh email (mỗi lượt là một bức thư), soi từng câu (F57).

const ZERO = { responsibility: 0, empathy: 0, repair: 0, respect: 0, excuse: false, minimize: false, contempt: false }
const PERFECT = { ...ZERO, responsibility: 2, empathy: 2, repair: 2, respect: 1 }

/** AI giả: trả tín hiệu đang đặt, trích nguyên văn cả lá thư làm bằng chứng. */
function createFakeLlm() {
  const calls: LlmRequest[] = []
  const fake = {
    signals: PERFECT as object,
    bubbles: ['Ừ, mình đọc thư rồi.'] as unknown[],
    highlights: [] as unknown[],
  }
  const llm: Llm = {
    async generateJson(req) {
      calls.push(req)
      const evidence = ['responsibility', 'empathy', 'repair'].map((signal) => ({ signal, quote: req.message }))
      return JSON.stringify({ safetyCrisis: 'none', signals: fake.signals, evidence, highlights: fake.highlights, bubbles: fake.bubbles })
    },
  }
  return { llm, calls, fake }
}

const SECRET = Buffer.from('e'.repeat(32))
const NOW = 1_800_000_000_000
let ai: ReturnType<typeof createFakeLlm>

const guestApp = (llm?: Llm) =>
  request(createApp({ llm: llm ?? ai.llm, now: () => NOW, rehearsalSecret: SECRET, vision: null, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } }))
type Agent = ReturnType<typeof guestApp> | ReturnType<typeof request.agent>

const CASE_20_BODY = 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.'
const SUBJECT = 'Em xin lỗi chuyện tối qua'

const startEmail = async (app: Agent, extra: Record<string, unknown> = {}) =>
  (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', channel: 'email', ...extra })).body as RehearsalState
const letter = (app: Agent, s: RehearsalState, message: unknown, subject?: unknown) =>
  app
    .post('/api/rehearsal/turn')
    .send(s.sessionId ? { sessionId: s.sessionId, message, subject, turnIndex: s.turnIndex } : { token: s.token, memory: s.memory, message, subject, turnIndex: s.turnIndex })

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  ai = createFakeLlm()
})
afterEach(() => vi.restoreAllMocks())

describe('POST /api/rehearsal/sessions với channel', () => {
  it('mặc định là chat: kiên nhẫn như v3 W1', async () => {
    const s = (await guestApp().post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    expect(s).toMatchObject({ channel: 'chat', patience: PATIENCE.start, patienceMax: PATIENCE.max })
  })

  it('email ranked: tối đa 3 bức thư, kiên nhẫn 3/3', async () => {
    const res = await guestApp().post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', channel: 'email' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ channel: 'email', patience: EMAIL_LIMITS.maxTurns, patienceMax: EMAIL_LIMITS.maxTurns, score: 30 })
  })

  it('email Tự do: không giới hạn thư như chat', async () => {
    const res = await guestApp().post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', channel: 'email', mode: 'unlimited' })
    expect(res.body).toMatchObject({ channel: 'email', patience: null, patienceMax: null })
  })

  it('channel lạ thì 400', async () => {
    for (const channel of ['fax', 1, null, 'EMAIL']) {
      const res = await guestApp().post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', channel })
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('channel không hợp lệ')
    }
  })

  it('token cấp trước W3 (không có channel) vẫn chơi được, coi là chat', async () => {
    const memory = [{ role: 'partner' as const, text: 'Giải thích đi.' }]
    const token = signToken(
      {
        v: 1,
        scenarioId: 'me-diem-thap',
        chatLang: 'vi',
        goalType: 'apology',
        mode: 'ranked',
        difficulty: 'medium',
        score: 30,
        patience: 10,
        turnIndex: 0,
        secretWishClaimed: false,
        status: 'playing',
        summary: null,
        windowHash: hashWindow(memory),
        exp: NOW + TOKEN_TTL_MS,
      },
      SECRET,
    )
    const res = await guestApp().post('/api/rehearsal/turn').send({ token, memory, message: 'con xin lỗi mẹ', turnIndex: 0 })
    expect(res.status).toBe(200)
    expect(res.body.channel).toBe('chat')
  })
})

describe('phiên email có lưu (DB)', () => {
  let t: ReturnType<typeof createTestApp>
  beforeEach(() => {
    t = createTestApp({ llm: ai.llm, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
  })
  afterEach(() => t.store.close())

  it('kênh được ghi vào DB và trả lại khi đọc cây', async () => {
    const browser = await t.signUp()
    const s = (await browser.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', channel: 'email' })).body as RehearsalState
    expect(s).toMatchObject({ channel: 'email', isEphemeral: false })
    expect(t.store.findRehearsal(s.sessionId!, t.store.findUserByEmail('ban@example.com')!.id)!.channel).toBe('email')
    const tree = await browser.get(`/api/rehearsal/sessions/${s.sessionId}`)
    expect(tree.body.state).toMatchObject({ channel: 'email', patienceMax: EMAIL_LIMITS.maxTurns })
  })
})

describe('POST /api/rehearsal/turn kênh email', () => {
  it('ca 19 qua route: thư hoàn hảo có tiêu đề rõ ở mức vừa → 75, thư 2 thắng và lộ điều thầm mong', async () => {
    const app = guestApp()
    const s = await startEmail(app)
    const r1 = await letter(app, s, 'Mẹ ơi, con xin lỗi vì giấu điểm 3.5. Con biết mẹ buồn vì tiền học phí. Tối nay con lập lịch học bù và gửi mẹ xem.', 'Con xin lỗi mẹ về điểm 3.5')
    expect(r1.status).toBe(200)
    expect(r1.body).toMatchObject({ channel: 'email', delta: 45, score: 75, patience: 2, status: 'playing' })
    expect(r1.body.reasonCodes).toContain('EMAIL_SUBJECT_CLEAR')
    const r2 = await letter(app, r1.body, 'Con đã ghi lịch học lên tủ lạnh rồi ạ. Chủ nhật này con nhờ cô giảng lại, tối con báo mẹ kết quả.', 'Lịch học bù của con')
    expect(r2.body).toMatchObject({ score: 100, status: 'won' })
    expect(r2.body.secretWish).toEqual(expect.any(String))
  })

  it('AI đọc "Tiêu đề: …" + dòng trống + thân thư; trí nhớ chỉ giữ thân thư; schema có highlights', async () => {
    const app = guestApp()
    const s = await startEmail(app)
    const r = await letter(app, s, '  Con xin lỗi mẹ.  ', '  Xin lỗi mẹ  ')
    const call = ai.calls.at(-1)!
    expect(call.message).toBe('Tiêu đề: Xin lỗi mẹ\n\nCon xin lỗi mẹ.')
    expect(call.system).toContain('# Kênh: email')
    expect(Object.keys((call.jsonSchema as { properties: object }).properties)).toEqual(['safetyCrisis', 'signals', 'evidence', 'highlights', 'bubbles'])
    expect((r.body as RehearsalTurnResponse).memory!.at(-2)).toEqual({ role: 'user', text: 'Con xin lỗi mẹ.' })
  })

  it('thiếu tiêu đề: trừ nhẹ (EMAIL_NO_SUBJECT), AI thấy "(không có tiêu đề)", thư trả lời "Re: Thư của bạn"', async () => {
    const app = guestApp()
    const s = await startEmail(app)
    const r = await letter(app, s, 'Con xin lỗi mẹ.')
    expect(ai.calls.at(-1)!.message.startsWith('Tiêu đề: (không có tiêu đề)\n\n')).toBe(true)
    expect(r.body.reasonCodes).toContain('EMAIL_NO_SUBJECT')
    expect(r.body.replySubject).toBe('Re: Thư của bạn')
    const re = await letter(app, s, 'Con xin lỗi mẹ.', 'RE: Điểm 3.5')
    expect(re.body.replySubject).toBe('Re: Điểm 3.5')
  })

  it('giới hạn theo kênh: thân thư ≤ 3000 (chat vẫn 500), tiêu đề ≤ 120 và phải là chữ', async () => {
    const app = guestApp()
    const s = await startEmail(app)
    expect((await letter(app, s, 'a'.repeat(EMAIL_LIMITS.body + 1), 'Tiêu đề')).status).toBe(400)
    expect((await letter(app, s, 'a'.repeat(EMAIL_LIMITS.body), 'x'.repeat(EMAIL_LIMITS.subject + 1))).status).toBe(400)
    expect((await letter(app, s, 'Con xin lỗi.', 42)).status).toBe(400)
    expect((await letter(app, s, '   ', 'Tiêu đề')).status).toBe(400)
    expect(ai.calls).toHaveLength(0)
    const long = await letter(app, s, `Con xin lỗi mẹ. ${'Con sẽ học bù mỗi tối. '.repeat(40)}`.slice(0, 1200), 'Xin lỗi mẹ')
    expect(long.status).toBe(200)
    const chat = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    expect((await letter(app, chat, 'a'.repeat(GAME.MAX_MESSAGE_LENGTH + 1))).status).toBe(400)
  })

  it('thư dài sau đó vẫn đi được trong cửa sổ trí nhớ (giới hạn mỗi tin nâng lên 3000)', async () => {
    const app = guestApp()
    const s = await startEmail(app, { mode: 'unlimited' })
    const body = `Con xin lỗi mẹ. ${'x'.repeat(2500)}`
    const r1 = await letter(app, s, body, 'Thư dài')
    expect(r1.status).toBe(200)
    expect((await letter(app, r1.body, 'Con thương mẹ.', 'Thư hai')).status).toBe(200)
  })

  it('Tự do: 11 thư dài liên tiếp không vượt giới hạn body (cửa sổ trí nhớ gửi lại tới 25 tin × 3000 ký tự)', async () => {
    ai.fake.signals = { ...ZERO, respect: 1 }
    ai.fake.bubbles = ['Mẹ đọc rồi. '.repeat(80)]
    const app = guestApp()
    let s = await startEmail(app, { mode: 'unlimited' })
    for (let i = 0; i < 11; i++) {
      // mỗi thư một chữ cái khác nhau để code không tính là lặp ý
      const body = `Thư ${i}: ${`${'bcdfghjklmnpqrst'[i]}ở `.repeat(990)}`.slice(0, EMAIL_LIMITS.body)
      const r = await letter(app, s, body, `Thư thứ ${i + 1} gửi mẹ`)
      expect(r.status, `thư ${i + 1}`).toBe(200)
      s = r.body
    }
    expect(s.memory!.length).toBeGreaterThanOrEqual(21)
  })

  it('nhân vật trả lời bằng MỘT thư: gộp bong bóng, bỏ dòng tiêu đề lỡ viết, kẹp ≤ 900 ký tự', async () => {
    ai.fake.bubbles = ['Tiêu đề: Re: gì đó\nMẹ đọc rồi.', 'Lần này mẹ tạm tin. '.repeat(80)]
    const app = guestApp()
    const r = (await letter(app, await startEmail(app), 'Con xin lỗi mẹ.', 'Xin lỗi mẹ')).body as RehearsalTurnResponse
    expect(r.bubbles).toHaveLength(1)
    expect(r.reply).toBe(r.bubbles[0].text)
    expect(r.reply.startsWith('Mẹ đọc rồi.')).toBe(true)
    expect(r.reply.length).toBeLessThanOrEqual(EMAIL_LIMITS.replyBody)
    expect(r.bubbles[0].delayMs).toEqual(expect.any(Number))
  })

  it('ca 20 qua route: X-Ray đỏ câu đổ lỗi ở đoạn 2; AI khen xanh câu đó vẫn đỏ; câu trích bịa bị bỏ', async () => {
    ai.fake.highlights = [
      { quote: 'Nhưng mà anh cũng có lỗi vì không nhắc em.', tone: 'green', kind: 'empathy', fix: '' },
      { quote: 'Em xin lỗi vì tối qua về muộn', tone: 'green', kind: 'responsibility', fix: '' },
      { quote: 'anh tha thứ cho em rồi', tone: 'green', kind: 'repair', fix: '' },
    ]
    const app = guestApp()
    const r = (await letter(app, await startEmail(app), CASE_20_BODY, SUBJECT)).body as RehearsalTurnResponse
    expect(r.xray!.map((h) => [h.paragraph, h.tone, h.kind, h.source])).toEqual([
      [0, 'green', 'responsibility', 'ai'],
      [1, 'red', 'blame', 'code'],
    ])
    const red = r.xray![1]
    expect(CASE_20_BODY.slice(red.start, red.end)).toBe('Nhưng mà anh cũng có lỗi vì không nhắc em.')
  })

  it('ranked: hết 3 thư chưa thắng thì thua', async () => {
    ai.fake.signals = { ...ZERO, responsibility: 1 }
    const app = guestApp()
    let s = await startEmail(app)
    const bodies = ['Con xin lỗi mẹ.', 'Mẹ đừng giận con nữa.', 'Con biết rồi mà mẹ.']
    for (const body of bodies) s = (await letter(app, s, body, 'Gửi mẹ')).body
    expect(s).toMatchObject({ status: 'lost', patience: 0, turnIndex: 3 })
  })

  it('tiêu đề có dấu hiệu khủng hoảng: dừng, không gọi AI, không có X-Ray', async () => {
    const app = guestApp()
    const s = await startEmail(app)
    const r = await letter(app, s, 'Con xin lỗi mẹ.', 'con muốn tự tử')
    expect(r.body.status).toBe('playing')
    expect(r.body.safety).toBeDefined()
    expect(r.body.xray).toBeUndefined()
    expect(ai.calls).toHaveLength(0)
  })

  it('lượt chat không có xray/replySubject và bỏ qua subject gửi kèm', async () => {
    const app = guestApp()
    const chat = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const r = await letter(app, chat, 'Con xin lỗi mẹ.', 'x'.repeat(500))
    expect(r.status).toBe(200)
    expect(r.body).not.toHaveProperty('xray')
    expect(r.body).not.toHaveProperty('replySubject')
    expect(ai.calls.at(-1)!.message).toBe('Con xin lỗi mẹ.')
  })
})

describe('email với AI giả của e2e (LLM_MODE=mock)', () => {
  it('thư ca 20 ở mức vừa: X-Ray đỏ đoạn 1, điểm 75, "Re: …", thân thư [mock]; thư xin lỗi thứ hai thì thắng', async () => {
    const app = guestApp(createMockLlm())
    const s = await startEmail(app)
    expect(s.score).toBe(30)
    const r1 = (await letter(app, s, CASE_20_BODY, SUBJECT)).body as RehearsalTurnResponse
    expect(r1.xray).toEqual([expect.objectContaining({ tone: 'red', kind: 'blame', paragraph: 1, source: 'code' })])
    expect(r1).toMatchObject({ score: 75, replySubject: 'Re: Em xin lỗi chuyện tối qua', status: 'playing' })
    expect(r1.reply.startsWith('[mock]')).toBe(true)
    expect(r1.bubbles).toHaveLength(1)
    const r2 = (await letter(app, r1, 'Em xin lỗi anh lần nữa, tối nay em nấu cơm chờ anh về.', 'Xin lỗi anh lần nữa')).body as RehearsalTurnResponse
    expect(r2.status).toBe('won')
  })
})

describe('phiên email có lưu: cây hội thoại giữ tiêu đề và X-Ray', () => {
  let t: ReturnType<typeof createTestApp>
  beforeEach(() => {
    t = createTestApp({ llm: ai.llm, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
  })
  afterEach(() => t.store.close())

  it('nút người chơi có subject + xray, nút nhân vật có subject "Re: …"; đọc cây và rẽ nhánh trả lại đủ', async () => {
    ai.fake.signals = { ...ZERO, responsibility: 1 } // thư nhạt để chưa thắng ở thư 2
    const browser = await t.signUp()
    const s = await startEmail(browser)
    const r1 = (await letter(browser, s, CASE_20_BODY, SUBJECT)).body as RehearsalTurnResponse
    expect(r1.xray).toHaveLength(1)
    const r2 = (await letter(browser, r1, 'Em sẽ nhắn trước mỗi khi về muộn.', 'Lần sau em báo trước')).body as RehearsalTurnResponse
    expect(r2.status).toBe('playing')

    const tree = (await browser.get(`/api/rehearsal/sessions/${s.sessionId}`)).body as RehearsalTreeResponse
    const userNode = tree.nodes.find((n) => n.id === r1.userNodeId)!
    const partnerNode = tree.nodes.find((n) => n.id === r1.partnerNodeId)!
    expect(userNode).toMatchObject({ role: 'user', text: CASE_20_BODY, subject: SUBJECT })
    expect(userNode.xray).toEqual(r1.xray)
    expect(partnerNode).toMatchObject({ role: 'partner', subject: 'Re: Em xin lỗi chuyện tối qua' })
    expect(tree.nodes[0].subject).toBeUndefined()

    const fork = await browser.post(`/api/rehearsal/sessions/${s.sessionId}/fork`).send({ nodeId: r2.userNodeId })
    expect(fork.status).toBe(200)
    const forked = fork.body as RehearsalTreeResponse
    expect(forked.state).toMatchObject({ channel: 'email', turnIndex: 1, patience: 2 })
    expect(forked.nodes.find((n) => n.id === r1.userNodeId)!.xray).toEqual(r1.xray)
    const again = await letter(browser, forked.state, 'Em xin lỗi, mai em đón anh lúc 6 giờ.', 'Mai em đón anh')
    expect(again.status).toBe(200)
    expect(again.body.replySubject).toBe('Re: Mai em đón anh')
  })

  it('thư không có tiêu đề: nút người chơi không có subject', async () => {
    const browser = await t.signUp()
    const s = await startEmail(browser)
    const r = (await letter(browser, s, 'Em xin lỗi anh.')).body as RehearsalTurnResponse
    const tree = (await browser.get(`/api/rehearsal/sessions/${s.sessionId}`)).body as RehearsalTreeResponse
    expect(tree.nodes.find((n) => n.id === r.userNodeId)!.subject).toBeUndefined()
    expect(tree.nodes.find((n) => n.id === r.partnerNodeId)!.subject).toBe('Re: Thư của bạn')
  })
})
