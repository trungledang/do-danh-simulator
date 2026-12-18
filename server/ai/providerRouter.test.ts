import { describe, expect, it } from 'vitest'
import type { Llm, LlmRequest } from '../llm'
import {
  createByokLlmFactory,
  createProLlmFromEnv,
  createProviderRouter,
  createProviderRouterFromEnv,
  detectByokProvider,
  ROLE_TEMPERATURE,
  withTemperature,
} from './providerRouter'

const REQ: LlmRequest = { system: 's', history: [], message: 'm', jsonSchema: {} }

// Llm giả ghi lại request để kiểm tra nhiệt độ và ai được gọi.
function spyLlm(name: string, fail = false) {
  const seen: LlmRequest[] = []
  const llm: Llm = {
    async generateJson(req) {
      seen.push(req)
      if (fail) throw Object.assign(new Error(`${name} hỏng`), { status: 429 })
      return `{"from":"${name}"}`
    },
  }
  return { llm, seen }
}

const GROQ_KEY = 'gsk_' + 'a'.repeat(40)
const GEMINI_KEY = 'AIza' + 'B'.repeat(35)

describe('withTemperature', () => {
  it('gắn nhiệt độ mặc định của vai nhưng không đè nhiệt độ request tự ghi', async () => {
    const { llm, seen } = spyLlm('x')
    const cold = withTemperature(llm, 0.1)
    await cold.generateJson(REQ)
    await cold.generateJson({ ...REQ, temperature: 0.7 })
    expect(seen.map((r) => r.temperature)).toEqual([0.1, 0.7])
  })
})

describe('createProviderRouter', () => {
  it('khách và free: một lần gọi "chấm rồi nhập vai" ở 0.55, đi chuỗi miễn phí', async () => {
    const free = spyLlm('free')
    const pro = spyLlm('pro')
    const router = createProviderRouter({ free: free.llm, pro: pro.llm })
    for (const tier of ['guest', 'free'] as const) {
      const r = router.forTier(tier)
      expect(r.pipeline).toBe('single')
      expect(await r.combined.generateJson(REQ)).toBe('{"from":"free"}')
    }
    expect(free.seen.map((r) => r.temperature)).toEqual([0.55, 0.55])
    expect(pro.seen).toHaveLength(0)
  })

  it('free có gửi key riêng cũng không dùng key đó (BYOK chỉ cho pro)', async () => {
    const free = spyLlm('free')
    const byok = spyLlm('byok')
    const router = createProviderRouter({ free: free.llm, createByokLlm: () => byok.llm })
    await router.forTier('free', { byokKey: GROQ_KEY }).combined.generateJson(REQ)
    expect(byok.seen).toHaveLength(0)
  })

  it('pro: tách Judge lạnh 0.1 và Actor nóng 0.85, đi chuỗi trả phí', async () => {
    const free = spyLlm('free')
    const pro = spyLlm('pro')
    const r = createProviderRouter({ free: free.llm, pro: pro.llm }).forTier('pro')
    expect(r.pipeline).toBe('dual')
    await r.judge.generateJson(REQ)
    await r.actor.generateJson(REQ)
    await r.advisor.generateJson(REQ)
    expect(pro.seen.map((x) => x.temperature)).toEqual([
      ROLE_TEMPERATURE.judge,
      ROLE_TEMPERATURE.actor,
      ROLE_TEMPERATURE.advisor,
    ])
    expect(free.seen).toHaveLength(0)
  })

  it('pro khi chưa cấu hình model trả phí: vẫn tách 2 lần gọi trên chuỗi miễn phí', async () => {
    const free = spyLlm('free')
    const r = createProviderRouter({ free: free.llm }).forTier('pro')
    expect(r.pipeline).toBe('dual')
    expect(await r.judge.generateJson(REQ)).toBe('{"from":"free"}')
  })

  it('pro có key riêng: dùng key trước, key hỏng thì rơi về chuỗi của server', async () => {
    const pro = spyLlm('pro')
    const good = spyLlm('byok')
    const ok = createProviderRouter({ free: spyLlm('free').llm, pro: pro.llm, createByokLlm: () => good.llm })
    expect(await ok.forTier('pro', { byokKey: GROQ_KEY }).actor.generateJson(REQ)).toBe('{"from":"byok"}')
    expect(pro.seen).toHaveLength(0)

    const bad = spyLlm('byok', true)
    const fallback = createProviderRouter({ free: spyLlm('free').llm, pro: pro.llm, createByokLlm: () => bad.llm })
    expect(await fallback.forTier('pro', { byokKey: GROQ_KEY }).actor.generateJson(REQ)).toBe('{"from":"pro"}')
    expect(bad.seen).toHaveLength(1)
  })

  it('key sai dạng (factory trả null) thì đi thẳng chuỗi server', async () => {
    const pro = spyLlm('pro')
    const r = createProviderRouter({ free: spyLlm('free').llm, pro: pro.llm, createByokLlm: () => null })
    expect(await r.forTier('pro', { byokKey: 'rác' }).judge.generateJson(REQ)).toBe('{"from":"pro"}')
  })
})

describe('detectByokProvider', () => {
  it('nhận đúng dạng key Groq và Gemini, khoảng trắng hai đầu được bỏ', () => {
    expect(detectByokProvider(GROQ_KEY)).toBe('groq')
    expect(detectByokProvider(`  ${GEMINI_KEY}\n`)).toBe('gemini')
  })

  it.each([
    ['rỗng', ''],
    ['quá ngắn', 'gsk_abc'],
    ['ký tự lạ (chèn header)', `gsk_${'a'.repeat(30)}\r\nX-Evil: 1`],
    ['nhà cung cấp chưa hỗ trợ', 'sk-' + 'a'.repeat(48)],
  ])('từ chối key %s', (_, key) => {
    expect(detectByokProvider(key)).toBeNull()
    expect(createByokLlmFactory()(key)).toBeNull()
  })
})

describe('createByokLlmFactory', () => {
  it('key Groq gọi Groq bằng chính key đó, không lẫn key của server', async () => {
    const auths: string[] = []
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      auths.push((init.headers as Record<string, string>).Authorization)
      return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }), { status: 200 })
    }) as unknown as typeof fetch
    const llm = createByokLlmFactory(fetchImpl)(GROQ_KEY)
    expect(llm).not.toBeNull()
    await llm!.generateJson(REQ)
    expect(auths).toEqual([`Bearer ${GROQ_KEY}`])
  })
})

describe('đọc cấu hình từ môi trường', () => {
  it('không có PRO_* thì chưa có chuỗi trả phí; mock không bao giờ có', () => {
    expect(createProLlmFromEnv({ GROQ_API_KEY: 'k' })).toBeNull()
    expect(createProLlmFromEnv({ LLM_MODE: 'mock', PRO_GROQ_MODELS: 'a', GROQ_API_KEY: 'k' })).toBeNull()
    expect(createProLlmFromEnv({ PRO_GROQ_MODELS: 'a, b', GROQ_API_KEY: 'k' })).not.toBeNull()
  })

  it('chế độ mock: mọi gói và key riêng đều trả lời bằng mock, không gọi mạng', async () => {
    const router = createProviderRouterFromEnv({ LLM_MODE: 'mock' })
    const pro = router.forTier('pro', { byokKey: GROQ_KEY })
    const out = JSON.parse(await pro.actor.generateJson({ ...REQ, message: 'Mình xin lỗi' }))
    expect(out).toHaveProperty('bubbles') // mock trả đúng dạng v3
  })
})
