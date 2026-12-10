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
const post = (llm: Llm, body: unknown) => request(createApp({ llm })).post('/api/turn').send(body as object)

describe('POST /api/turn', () => {
  it('happy path: trả reply, cộng điểm, status', async () => {
    const { llm, calls } = fakeLlm('{"reply":"Hừ, được rồi","delta":15,"emotion":"sulky"}')
    const res = await post(llm, valid)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ reply: 'Hừ, được rồi', delta: 15, emotion: 'sulky', score: 35, status: 'playing' })

    const req = calls[0]
    expect(req.message).toBe(valid.message)
    expect(req.system).toContain('Mẹ') // persona của kịch bản
    expect(req.jsonSchema).toBeDefined()
    // Gemini cần lượt đầu là 'user'; lượt của nhân vật map sang 'model'
    expect(req.history[0].role).toBe('user')
    expect(req.history.at(-1)).toEqual({ role: 'model', text: OPENING.text })
  })

  it('kẹp delta 999 về 30', async () => {
    const { llm } = fakeLlm('{"reply":"Ôi con","delta":999,"emotion":"happy"}')
    const res = await post(llm, { ...valid, score: 50 })
    expect(res.body.delta).toBe(30)
    expect(res.body.score).toBe(80)
  })

  it('thắng khi đạt 100', async () => {
    const { llm } = fakeLlm('{"reply":"Mẹ tha","delta":20,"emotion":"happy"}')
    const res = await post(llm, { ...valid, score: 90 })
    expect(res.body).toMatchObject({ score: 100, status: 'won' })
  })

  it('thua ở lượt thứ 10 nếu chưa đủ 100', async () => {
    const history: ChatMessage[] = [OPENING]
    for (let i = 0; i < 9; i++) history.push({ role: 'user', text: `câu ${i}` }, { role: 'partner', text: 'Hừ' })
    const { llm } = fakeLlm('{"reply":"Thôi","delta":5,"emotion":"sulky"}')
    const res = await post(llm, { ...valid, history })
    expect(res.body).toMatchObject({ score: 25, status: 'lost' })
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
