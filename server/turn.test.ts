import request from 'supertest'
import { describe, expect, it } from 'vitest'
import type { ChatMessage, TurnRequest } from '../shared/contract'
import { createApp } from './app'
import type { Llm, LlmRequest } from './llm'

function fakeLlm(output: string | Error) {
  const calls: LlmRequest[] = []
  const llm: Llm = {
    async generateJson(req) {
      calls.push(req)
      if (output instanceof Error) throw output
      return output
    },
  }
  return { llm, calls }
}

const OPENING = { role: 'partner' as const, text: 'Con giải thích cho mẹ xem?' }
const valid: TurnRequest = {
  scenarioId: 'me-diem-thap',
  score: 20,
  history: [OPENING],
  message: 'Con xin lỗi mẹ, con sẽ học lại',
}
const PERFECT = { responsibility: 2, empathy: 2, repair: 2, respect: 1 } // = 24 điểm thô
const judge = (signals: object, reply = 'Hừ, được rồi') => JSON.stringify({ signals, reply })

const post = (llm: Llm, body: unknown) => request(createApp({ llm })).post('/api/turn').send(body as object)

describe('POST /api/turn', () => {
  it('happy path: điểm do code tính từ signals, emotion theo điểm, có lý do', async () => {
    const { llm, calls } = fakeLlm(judge(PERFECT))
    const res = await post(llm, { ...valid, score: 50 })
    expect(res.status).toBe(200)
    // 24 × hệ số tiếp nhận 0.8 (điểm 30..69) = 19.2 → 19
    expect(res.body).toMatchObject({ reply: 'Hừ, được rồi', delta: 19, score: 69, emotion: 'sulky', status: 'playing' })
    expect(res.body.reasons).toContain('✓ Nhận lỗi cụ thể')
    // v3.0 W0: cùng lý do nhưng dạng mã, FE tự dịch theo ngôn ngữ
    expect(res.body.reasonCodes).toEqual(['RESPONSIBILITY_HIGH', 'EMPATHY_HIGH', 'REPAIR_HIGH', 'RESPECT_HIGH'])
    expect(res.body.secretWish).toBeUndefined() // đang chơi thì KHÔNG lộ
    // v3.0 W1: lời nhân vật kèm dạng bong bóng có độ trễ gõ, reply giữ cho FE cũ
    expect(res.body.bubbles).toEqual([{ text: 'Hừ, được rồi', delayMs: expect.any(Number) }])
    expect(res.body.safety).toBeUndefined()

    const req = calls[0]
    expect(req.message).toBe(valid.message)
    expect(req.system).toContain('Mẹ') // persona của kịch bản
    expect(req.jsonSchema).toBeDefined()
    // Gemini cần lượt đầu là 'user'; lượt của nhân vật map sang 'model'
    expect(req.history[0].role).toBe('user')
    expect(req.history.at(-1)).toEqual({ role: 'model', text: OPENING.text })
  })

  it('LLM không tự cho điểm được: delta/emotion trong output bị bỏ qua', async () => {
    const { llm } = fakeLlm('{"reply":"Ôi con","delta":999,"emotion":"happy","signals":{}}')
    const res = await post(llm, { ...valid, score: 50 })
    expect(res.body).toMatchObject({ delta: 0, score: 50, emotion: 'sulky' })
  })

  it('câu quá đáng (khinh miệt + coi nhẹ) thì block ngay: điểm về 0, thua', async () => {
    const { llm } = fakeLlm(judge({ contempt: true, minimize: true }, 'Block.'))
    const res = await post(llm, { ...valid, score: 80 })
    expect(res.body).toMatchObject({ score: 0, delta: -80, status: 'lost' })
    expect(res.body.reasons).toContain('✗ Quá đáng: bị block ngay 🚫')
    expect(res.body.reasonCodes).toEqual(['MINIMIZE', 'CONTEMPT', 'INSTANT_BLOCK'])
  })

  it('kịch bản khó trừ nặng hơn kịch bản vừa', async () => {
    const { llm } = fakeLlm(judge({ excuse: true }))
    const medium = await post(llm, { ...valid, scenarioId: 'me-diem-thap', score: 50 })
    const hard = await post(llm, { ...valid, scenarioId: 'giang-vien-tre-han', score: 50 })
    expect(hard.body.delta).toBeLessThan(medium.body.delta)
  })

  it('người chơi chọn "khó" thì trừ nặng hơn độ khó mặc định của nhân vật', async () => {
    const { llm } = fakeLlm(judge({ excuse: true }))
    const base = await post(llm, { ...valid, scenarioId: 'me-diem-thap', score: 50 })
    const hard = await post(llm, { ...valid, scenarioId: 'me-diem-thap', score: 50, difficulty: 'hard' })
    expect(hard.body.delta).toBeLessThan(base.body.delta)
  })

  it('difficulty sai thì 400', async () => {
    const { llm } = fakeLlm(judge({}))
    const res = await post(llm, { ...valid, difficulty: 'insane' })
    expect(res.status).toBe(400)
  })

  it('thắng khi đạt 100', async () => {
    const { llm } = fakeLlm(judge(PERFECT, 'Mẹ tha'))
    const res = await post(llm, { ...valid, score: 90 })
    expect(res.body).toMatchObject({ score: 100, status: 'won', emotion: 'happy' })
    expect(res.body.secretWish).toMatch(/\S/) // hết ván thì tiết lộ điều thầm mong
  })

  it('thua ở lượt thứ 10 nếu chưa đủ 100', async () => {
    const history: ChatMessage[] = [OPENING]
    for (let i = 0; i < 9; i++) history.push({ role: 'user', text: `câu ${i}` }, { role: 'partner', text: 'Hừ' })
    const { llm } = fakeLlm(judge({ responsibility: 1 }, 'Thôi'))
    const res = await post(llm, { ...valid, history })
    // xin lỗi chung chung: 3 × 0.6 (điểm < 30) = 1.8 → 2
    expect(res.body).toMatchObject({ score: 22, status: 'lost' })
  })

  it.each([
    ['message rỗng', { ...valid, message: '   ' }],
    ['message > 500 ký tự', { ...valid, message: 'a'.repeat(501) }],
    ['score ngoài 0..100', { ...valid, score: 150 }],
    ['score không phải số nguyên', { ...valid, score: 'abc' }],
    ['history không phải mảng', { ...valid, history: 'x' }],
    ['history role sai', { ...valid, history: [{ role: 'admin', text: 'hi' }] }],
    ['thiếu scenarioId', { ...valid, scenarioId: undefined }],
    ['body rỗng', {}],
  ])('400 khi %s', async (_name, body) => {
    const { llm, calls } = fakeLlm('{}')
    const res = await post(llm, body)
    expect(res.status).toBe(400)
    expect(res.body.error).toEqual(expect.any(String))
    expect(calls).toHaveLength(0) // không tốn token cho request sai
  })

  it('400 khi đã hết 10 lượt', async () => {
    const history: ChatMessage[] = [OPENING]
    for (let i = 0; i < 10; i++) history.push({ role: 'user', text: `câu ${i}` }, { role: 'partner', text: 'Hừ' })
    const { llm } = fakeLlm('{}')
    const res = await post(llm, { ...valid, history: history.slice(0, 20) })
    expect(res.status).toBe(400)
  })

  it('404 khi kịch bản không tồn tại', async () => {
    const { llm } = fakeLlm('{}')
    const res = await post(llm, { ...valid, scenarioId: 'khong-co' })
    expect(res.status).toBe(404)
  })

  it('502 khi LLM ném lỗi (quota, mạng)', async () => {
    const { llm } = fakeLlm(Object.assign(new Error('quota'), { status: 429 }))
    const res = await post(llm, valid)
    expect(res.status).toBe(502)
    expect(res.body.error).toMatch(/thử lại/i)
  })

  it('502 khi LLM trả rác', async () => {
    const { llm } = fakeLlm('Xin lỗi, tôi không thể giúp')
    const res = await post(llm, valid)
    expect(res.status).toBe(502)
  })
})
