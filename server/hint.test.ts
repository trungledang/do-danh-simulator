import request from 'supertest'
import { describe, expect, it } from 'vitest'
import type { HintRequest } from '../shared/contract'
import { createApp } from './app'
import { createMockLlm, type Llm, type LlmRequest } from './llm'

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

const valid: HintRequest = {
  scenarioId: 'giang-vien-tre-han',
  score: 35,
  history: [
    { role: 'partner', text: 'Cho tôi một lý do để không cho em 0 điểm.' },
    { role: 'user', text: 'Em bị ốm ạ' },
    { role: 'partner', text: 'Ốm mà vẫn đăng story đi chơi à?' },
  ],
}
const post = (llm: Llm, body: unknown) => request(createApp({ llm })).post('/api/hint').send(body as object)

describe('POST /api/hint', () => {
  it('trả gợi ý + lý do, prompt chứa persona và hội thoại', async () => {
    const { llm, calls } = fakeLlm('{"suggestion":"Em xin lỗi thầy, em đã nói dối.","why":"Thầy đánh giá cao sự trung thực."}')
    const res = await post(llm, valid)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ suggestion: 'Em xin lỗi thầy, em đã nói dối.', why: 'Thầy đánh giá cao sự trung thực.' })

    const req = calls[0]
    expect(req.system).toContain('Thầy Minh')
    expect(req.message).toContain('Ốm mà vẫn đăng story') // Quân sư thấy được hội thoại
    expect(req.jsonSchema).toBeDefined()
  })

  it('chấp nhận history rỗng (chưa nói câu nào)', async () => {
    const { llm } = fakeLlm('{"suggestion":"Em xin lỗi thầy","why":"Mở đầu bằng nhận lỗi"}')
    const res = await post(llm, { ...valid, history: [] })
    expect(res.status).toBe(200)
  })

  it.each([
    ['score sai', { ...valid, score: -1 }],
    ['history sai', { ...valid, history: [{ role: 'x', text: 'a' }] }],
    ['thiếu scenarioId', { score: 20, history: [] }],
  ])('400 khi %s', async (_n, body) => {
    const { llm, calls } = fakeLlm('{}')
    const res = await post(llm, body)
    expect(res.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('404 khi kịch bản không tồn tại', async () => {
    const { llm } = fakeLlm('{}')
    expect((await post(llm, { ...valid, scenarioId: 'nope' })).status).toBe(404)
  })

  it.each([
    ['LLM ném lỗi', new Error('quota')],
    ['JSON hỏng', 'abc'],
    ['suggestion rỗng', '{"suggestion":"  ","why":"x"}'],
  ])('502 khi %s', async (_n, out) => {
    const { llm } = fakeLlm(out)
    expect((await post(llm, valid)).status).toBe(502)
  })

  it('mock LLM trả gợi ý hợp lệ (dùng cho e2e/CI)', async () => {
    const res = await post(createMockLlm(), valid)
    expect(res.status).toBe(200)
    expect(res.body.suggestion).toEqual(expect.any(String))
  })
})
