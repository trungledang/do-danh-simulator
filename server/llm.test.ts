import { describe, expect, it } from 'vitest'
import { createFallbackLlm, createGroqLlm, createLlmFromEnv, DEFAULT_TEMPERATURE, GROQ_MODELS, type Llm } from './llm'

type Call = { url: string; body: Record<string, unknown>; headers: Record<string, string> }

function fakeFetch(responses: { status: number; content?: string }[]) {
  const calls: Call[] = []
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> })
    const r = responses[Math.min(calls.length - 1, responses.length - 1)]
    const body = r.status === 200 ? { choices: [{ message: { content: r.content } }] } : { error: { message: 'x' } }
    return new Response(JSON.stringify(body), { status: r.status })
  }) as unknown as typeof fetch
  return { impl, calls }
}

const REQ = {
  system: 'Bạn là mẹ',
  history: [
    { role: 'user' as const, text: '(mở)' },
    { role: 'model' as const, text: 'Giải thích đi!' },
  ],
  message: 'Con xin lỗi',
  jsonSchema: { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] },
}

describe('createGroqLlm', () => {
  it('gửi đúng định dạng OpenAI-compatible + JSON schema strict', async () => {
    const { impl, calls } = fakeFetch([{ status: 200, content: '{"reply":"Hừ"}' }])
    const out = await createGroqLlm('gsk_test', 'openai/gpt-oss-120b', impl).generateJson(REQ)

    expect(out).toBe('{"reply":"Hừ"}')
    const { url, body, headers } = calls[0]
    expect(url).toContain('api.groq.com/openai/v1/chat/completions')
    expect(headers.Authorization).toBe('Bearer gsk_test')
    expect(body.model).toBe('openai/gpt-oss-120b')
    expect(body.reasoning_effort).toBe('low')
    expect(body.messages).toEqual([
      { role: 'system', content: 'Bạn là mẹ' },
      { role: 'user', content: '(mở)' },
      { role: 'assistant', content: 'Giải thích đi!' },
      { role: 'user', content: 'Con xin lỗi' },
    ])
    expect(body.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true, schema: REQ.jsonSchema } })
  })

  it('schema nhiều key: gửi key có số để Groq sinh đúng thứ tự chấm → diễn, nhận về thì trả lại tên gốc', async () => {
    const jsonSchema = { type: 'object', properties: { signals: { type: 'object' }, evidence: { type: 'array' }, bubbles: { type: 'array' } }, required: ['signals', 'evidence', 'bubbles'], additionalProperties: false }
    const { impl, calls } = fakeFetch([
      { status: 200, content: '{"p00_signals":{"p01_giu":1},"p01_evidence":[],"p02_bubbles":["Hừ"]}' },
      { status: 200, content: '{"p00_signals":' },
    ])
    const llm = createGroqLlm('k', 'qwen/qwen3.8-27b', impl)
    expect(JSON.parse(await llm.generateJson({ ...REQ, jsonSchema }))).toEqual({ signals: { p01_giu: 1 }, evidence: [], bubbles: ['Hừ'] })
    const sent = (calls[0].body.response_format as { json_schema: { schema: { properties: object; required: string[] } } }).json_schema.schema
    expect(Object.keys(sent.properties)).toEqual(['p00_signals', 'p01_evidence', 'p02_bubbles'])
    expect(Object.keys(sent.properties).sort()).toEqual(Object.keys(sent.properties))
    expect(sent.required).toEqual(['p00_signals', 'p01_evidence', 'p02_bubbles'])
    expect(await llm.generateJson({ ...REQ, jsonSchema })).toBe('{"p00_signals":')
  })

  it('qwen tắt suy luận (bật thì JSON hỏng: json_validate_failed)', async () => {
    const { impl, calls } = fakeFetch([{ status: 200, content: '{}' }])
    await createGroqLlm('k', 'qwen/qwen3.8-27b', impl).generateJson(REQ)
    expect(calls[0].body.reasoning_effort).toBe('none')
  })

  it('gửi nhiệt độ theo request, mặc định 0.9 khi request không ghi', async () => {
    const { impl, calls } = fakeFetch([{ status: 200, content: '{}' }])
    await createGroqLlm('k', 'qwen/qwen3.8-27b', impl).generateJson({ ...REQ, temperature: 0.1 })
    await createGroqLlm('k', 'qwen/qwen3.8-27b', impl).generateJson(REQ)
    expect(calls[0].body.temperature).toBe(0.1)
    expect(calls[1].body.temperature).toBe(DEFAULT_TEMPERATURE)
  })

  it('lỗi HTTP ném kèm status', async () => {
    const { impl } = fakeFetch([{ status: 429 }])
    await expect(createGroqLlm('k', 'qwen/qwen3.8-27b', impl).generateJson(REQ)).rejects.toMatchObject({ status: 429 })
  })
})

describe('createFallbackLlm', () => {
  const ok = (out: string): Llm => ({ generateJson: async () => out })
  const fail = (status: number): Llm => ({
    generateJson: async () => {
      throw Object.assign(new Error(`e${status}`), { status })
    },
  })

  it('model đầu lỗi (429, 400 JSON hỏng...) thì thử model sau', async () => {
    const llm = createFallbackLlm([
      { name: 'a', llm: fail(429) },
      { name: 'b', llm: fail(400) },
      { name: 'c', llm: ok('{"reply":"c"}') },
    ])
    expect(await llm.generateJson(REQ)).toBe('{"reply":"c"}')
  })

  it('tất cả đều lỗi thì ném lỗi cuối', async () => {
    const llm = createFallbackLlm([
      { name: 'a', llm: fail(429) },
      { name: 'b', llm: fail(503) },
    ])
    await expect(llm.generateJson(REQ)).rejects.toMatchObject({ status: 503 })
  })

  it('chuỗi Groq mặc định bắt đầu bằng qwen (tiếng Việt tốt nhất khi đo)', () => {
    expect(GROQ_MODELS[0]).toBe('qwen/qwen3.8-27b')
  })
})

describe('createLlmFromEnv chọn provider', () => {
  it('LLM_MODE=mock luôn là mock', async () => {
    const llm = createLlmFromEnv({ LLM_MODE: 'mock', GROQ_API_KEY: 'k' })
    expect(await llm.generateJson({ ...REQ, message: 'xin lỗi' })).toContain('[mock]')
  })
  it('thứ tự chuỗi: Gemini → qwen → gpt-oss', () => {
    const logs: string[] = []
    const orig = console.log
    console.log = (m: string) => void logs.push(m)
    createLlmFromEnv({ GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k' })
    console.log = orig
    expect(logs[0]).toBe('[llm] chuỗi model: gemini-3.1-flash-lite → qwen/qwen3.8-27b → openai/gpt-oss-120b → openai/gpt-oss-20b')
  })

  it('không có key nào thì dùng mock', async () => {
    expect(await createLlmFromEnv({}).generateJson(REQ)).toContain('[mock]')
  })
})
