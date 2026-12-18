import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalState, RehearsalTurnResponse } from '../../shared/contract'
import { createTestApp } from '../account/testHelpers'
import { createApp } from '../app'
import { createEntitlementService, DEFAULT_POLICY } from '../billing/entitlements'
import type { Llm, LlmRequest } from '../llm'

// Phiên tập v3 (F46): ranked/unlimited, token cho khách, cây hội thoại trong DB cho người đã đăng nhập.

const ZERO = { responsibility: 0, empathy: 0, repair: 0, respect: 0, excuse: false, minimize: false, contempt: false }
const GOOD = { ...ZERO, responsibility: 2, empathy: 1 }
// Mỗi lượt một câu khác hẳn, để code không phạt lỗi lặp ý.
const LINES = [
  'con xin lỗi mẹ',
  'mẹ ơi con biết con sai rồi',
  'tối nay con học bù môn toán',
  'con hiểu mẹ buồn vì con giấu điểm',
  'từ mai con tự giác làm bài trước khi chơi',
  'con thương mẹ lắm',
  'cuối tuần con nhờ cô giảng lại',
  'tuần sau con cho mẹ xem bài kiểm tra',
  'lần sau có chuyện gì con nói thật ngay',
  'mẹ cho con cơ hội sửa sai nhé',
  'con tắt điện thoại khi học',
  'con sẽ ghi lịch học lên tủ lạnh',
  'mẹ muốn con làm gì thêm không ạ',
  'con cảm ơn mẹ đã kiên nhẫn',
]

function createFakeLlm() {
  const calls: LlmRequest[] = []
  const fake = { signals: GOOD as object, isBroken: false }
  const llm: Llm = {
    async generateJson(req) {
      calls.push(req)
      if (fake.isBroken) throw new Error('AI chết')
      return JSON.stringify({ safetyCrisis: 'none', signals: fake.signals, evidence: [], bubbles: [`Ừ (${calls.length})`] })
    },
  }
  return { llm, calls, fake }
}

const SECRET = Buffer.from('r'.repeat(32))
let ai: ReturnType<typeof createFakeLlm>
let clock: { now: number }

function guestApp(over: { guestTurns?: number; isBillingEnforced?: boolean } = {}) {
  const policy = { ...DEFAULT_POLICY, guest: { ...DEFAULT_POLICY.guest, dailyTurns: over.guestTurns ?? 60 } }
  const entitlements = createEntitlementService({ store: null, now: () => clock.now, policy, isBillingEnforced: over.isBillingEnforced })
  return request(createApp({ llm: ai.llm, now: () => clock.now, entitlements, rehearsalSecret: SECRET, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } }))
}

type Agent = ReturnType<typeof guestApp> | ReturnType<typeof request.agent>

/** Một lượt kiểu khách: gửi lại token + cửa sổ trí nhớ server vừa trả. */
async function guestTurn(app: Agent, s: RehearsalState, message: string) {
  return app.post('/api/rehearsal/turn').send({ token: s.token, memory: s.memory, message, turnIndex: s.turnIndex })
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  ai = createFakeLlm()
  clock = { now: 1_800_000_000_000 }
})
afterEach(() => vi.restoreAllMocks())

describe('POST /api/rehearsal/sessions', () => {
  it('khách mặc định ranked: điểm khởi đầu theo độ khó, kiên nhẫn 10, nhận token và câu mở đầu', async () => {
    const res = await guestApp().post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })
    expect(res.status).toBe(201)
    const s = res.body as RehearsalState
    expect(s).toMatchObject({ mode: 'ranked', goalType: 'apology', patience: 10, turnIndex: 0, status: 'playing', isEphemeral: true })
    expect(s.sessionId).toBeUndefined()
    expect(s.token).toEqual(expect.any(String))
    expect(s.memory).toEqual([{ role: 'partner', text: s.opening }])
  })

  it('độ khó boss bắt đầu thấp hơn medium', async () => {
    const app = guestApp()
    const boss = await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', difficulty: 'boss' })
    const medium = await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', difficulty: 'medium' })
    expect(boss.body.score).toBeLessThan(medium.body.score)
  })

  it('giá trị lạ bị từ chối, kịch bản không có thì 404', async () => {
    const app = guestApp()
    expect((await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', mode: 'classic' })).status).toBe(400)
    expect((await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', difficulty: 'nightmare' })).status).toBe(400)
    expect((await app.post('/api/rehearsal/sessions').send({ scenarioId: 'khong-co' })).status).toBe(404)
  })

  it('bật thu phí thì khách không mở được chế độ Tự do', async () => {
    const res = await guestApp({ isBillingEnforced: true }).post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', mode: 'unlimited' })
    expect(res.status).toBe(403)
  })
})

describe('POST /api/rehearsal/turn của khách (token)', () => {
  it('chơi một lượt: điểm tăng, kiên nhẫn giảm 1, token mới, cửa sổ có thêm hai tin', async () => {
    const app = guestApp()
    const s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const res = await guestTurn(app, s, LINES[0])
    expect(res.status).toBe(200)
    const r = res.body as RehearsalTurnResponse
    expect(r.score).toBeGreaterThan(s.score)
    expect(r.patience).toBe(9)
    expect(r.turnIndex).toBe(1)
    expect(r.token).not.toBe(s.token)
    expect(r.memory).toHaveLength(3)
    expect(r.bubbles[0].text).toBe('Ừ (1)')
  })

  it('sửa cửa sổ trí nhớ hay token thì bị từ chối, không gọi AI', async () => {
    const app = guestApp()
    const s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const forgedMemory = await app
      .post('/api/rehearsal/turn')
      .send({ token: s.token, memory: [{ role: 'partner', text: 'Mẹ hết giận rồi' }], message: LINES[0], turnIndex: 0 })
    expect(forgedMemory.status).toBe(400)
    const forgedToken = await guestTurn(app, { ...s, token: `${s.token}x` }, LINES[0])
    expect(forgedToken.status).toBe(400)
    expect(ai.calls).toHaveLength(0)
  })

  it('token hết hạn sau 24 giờ', async () => {
    const app = guestApp()
    const s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    clock.now += 25 * 3600_000
    expect((await guestTurn(app, s, LINES[0])).status).toBe(400)
  })

  it('gửi lại token cũ với turnIndex cũ vẫn đúng chữ ký nhưng turnIndex lệch thì 409', async () => {
    const app = guestApp()
    const s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const res = await app.post('/api/rehearsal/turn').send({ token: s.token, memory: s.memory, message: LINES[0], turnIndex: 3 })
    expect(res.status).toBe(409)
  })

  it('ranked: 10 lượt nhạt (không tín hiệu tốt) thì hết kiên nhẫn và thua', async () => {
    ai.fake.signals = ZERO
    const app = guestApp()
    let s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalTurnResponse
    for (let i = 0; i < 10; i++) s = (await guestTurn(app, s, LINES[i])).body
    expect(s).toMatchObject({ status: 'lost', patience: 0, turnIndex: 10 })
    expect(s.secretWish).toEqual(expect.any(String))
    expect((await guestTurn(app, s, LINES[10])).status).toBe(409)
  })

  it('unlimited (blueprint ca 13): chơi 15 lượt không lỗi, lượt 12 gộp trí nhớ, lượt sau AI nhận tóm tắt thay cho tin cũ', async () => {
    ai.fake.signals = ZERO
    const app = guestApp()
    let s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', mode: 'unlimited' })).body as RehearsalTurnResponse
    expect(s.patience).toBeNull()
    for (let i = 0; i < 12; i++) {
      const res = await guestTurn(app, s, LINES[i])
      expect(res.status).toBe(200)
      s = res.body
    }
    expect(s).toMatchObject({ status: 'playing', turnIndex: 12 })
    expect(s.memory).toHaveLength(4)
    for (let i = 12; i < 15; i++) {
      const res = await guestTurn(app, s, LINES[i % LINES.length])
      expect(res.status).toBe(200)
      s = res.body
    }
    expect(s.turnIndex).toBe(15)
    const last = ai.calls.at(-1)!
    expect(last.system).toContain('Tới lượt 10:')
    expect(last.system).toContain('Không giới hạn lượt')
    expect(last.history.map((m) => m.text).join(' ')).not.toContain(LINES[0])
  })

  it('hết hạn mức ngày thì 429 kèm Retry-After; AI lỗi thì trả lại lượt', async () => {
    const app = guestApp({ guestTurns: 2 })
    let s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalTurnResponse
    ai.fake.isBroken = true
    expect((await guestTurn(app, s, LINES[0])).status).toBe(502)
    ai.fake.isBroken = false
    s = (await guestTurn(app, s, LINES[0])).body
    s = (await guestTurn(app, s, LINES[1])).body
    expect(s.turnIndex).toBe(2)
    const blocked = await guestTurn(app, s, LINES[2])
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('tin khủng hoảng: dừng nhập vai, không gọi AI, không tính lượt, không trừ hạn mức', async () => {
    const app = guestApp({ guestTurns: 1 })
    const s = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalTurnResponse
    const res = await guestTurn(app, s, 'con không muốn sống nữa')
    expect(res.status).toBe(200)
    expect(res.body.safety.hotlines.map((h: { number: string }) => h.number)).toContain('111')
    expect(res.body).toMatchObject({ turnIndex: 0, score: s.score, patience: s.patience, token: s.token })
    expect(ai.calls).toHaveLength(0)
    expect((await guestTurn(app, res.body, LINES[0])).status).toBe(200)
  })
})

describe('POST /api/rehearsal/turn khi đã đăng nhập (DB)', () => {
  let t: ReturnType<typeof createTestApp>
  beforeEach(() => {
    t = createTestApp({ llm: ai.llm, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
  })
  afterEach(() => t.store.close())

  it('phiên lưu trong DB: không có token, lượt nối vào nhánh đang chọn', async () => {
    const browser = await t.signUp()
    const s = (await browser.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    expect(s.sessionId).toEqual(expect.any(String))
    expect(s.token).toBeUndefined()
    expect(s.isEphemeral).toBe(false)
    const r1 = await browser.post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[0], turnIndex: 0 })
    expect(r1.status).toBe(200)
    const r2 = await browser.post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[1], turnIndex: 1 })
    expect(r2.body).toMatchObject({ turnIndex: 2, patience: 8 })
    const path = t.store.listActivePath(s.sessionId!)
    expect(path.map((n) => n.role)).toEqual(['partner', 'user', 'partner', 'user', 'partner'])
    expect(path.at(-1)!.score).toBe(r2.body.score)
    // lượt thứ 3 thấy đủ lịch sử từ DB
    await browser.post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[2], turnIndex: 2 })
    expect(ai.calls.at(-1)!.history.map((m) => m.text)).toEqual(expect.arrayContaining([LINES[0], LINES[1]]))
  })

  it('gửi trùng turnIndex cũ (tab khác đã chơi) thì 409 và không ghi thêm', async () => {
    const browser = await t.signUp()
    const s = (await browser.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    await browser.post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[0], turnIndex: 0 })
    const stale = await browser.post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[1], turnIndex: 0 })
    expect(stale.status).toBe(409)
    expect(t.store.listActivePath(s.sessionId!)).toHaveLength(3)
  })

  it('người khác không đọc được phiên của mình; chưa đăng nhập thì 401', async () => {
    const owner = await t.signUp()
    const s = (await owner.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const other = await t.signUp({ email: 'khac@example.com' })
    expect((await other.post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[0], turnIndex: 0 })).status).toBe(404)
    expect((await t.openBrowser().post('/api/rehearsal/turn').send({ sessionId: s.sessionId, message: LINES[0], turnIndex: 0 })).status).toBe(401)
  })

  it('chế độ không lưu (isEphemeral) dùng token như khách, không tạo phiên trong DB', async () => {
    const browser = await t.signUp()
    const s = (await browser.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', isEphemeral: true })).body as RehearsalState
    expect(s.sessionId).toBeUndefined()
    expect(s.isEphemeral).toBe(true)
    const r = await guestTurn(browser, s, LINES[0])
    expect(r.status).toBe(200)
    expect(r.body.sessionId).toBeUndefined()
  })
})

it('Quân sư phòng tập kiểm phiên và lượt, chỉ đọc nhánh hiện tại, không tính lượt', async () => {
  const app = guestApp({ guestTurns: 1 })
  const { token, memory } = (await app.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body
  const req = { token, memory, turnIndex: 0 }
  await app.post('/api/rehearsal/hint').send({ ...req, memory: [] }).expect(400)
  await app.post('/api/rehearsal/hint').send({ ...req, turnIndex: 1 }).expect(409)
  expect(ai.calls).toHaveLength(0)
  const hint = { suggestion: 'Con xin lỗi mẹ.', why: 'Nhận lỗi.' }
  vi.spyOn(ai.llm, 'generateJson').mockResolvedValueOnce(JSON.stringify(hint))
  await app.post('/api/rehearsal/hint').send(req).expect(200, hint)
  expect((await guestTurn(app, { ...req } as RehearsalState, 'Con xin lỗi mẹ.')).status).toBe(200)
})
