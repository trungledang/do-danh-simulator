import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalState } from '../../shared/contract'
import { EMAIL_LIMITS } from '../../shared/contract'
import { PATIENCE } from '../../shared/rules'
import { createTestApp } from '../account/testHelpers'
import { createApp } from '../app'
import type { Llm, LlmRequest } from '../llm'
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

const guestApp = () =>
  request(createApp({ llm: ai.llm, now: () => NOW, rehearsalSecret: SECRET, vision: null, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } }))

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
