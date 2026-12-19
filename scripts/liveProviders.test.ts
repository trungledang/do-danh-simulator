import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLlmFromEnv, DEFAULT_MODEL, FALLBACK_MODEL, type Llm, type LlmRequest } from '../server/llm'
import { createPacer, type Clock } from './evalPacing'
import { buildLiveLlm, chatChainSpecs, createStats, pacedModel, QuotaExhaustedError, totalCalls, visionChainSpecs, type PacingContext } from './liveProviders'

// Chuỗi model thật của eval:live: cùng thứ tự với server, mỗi model đi qua bộ giới hạn, thử lại và bộ đếm.

function fakeClock(start = 0): Clock & { sleeps: number[] } {
  let t = start
  const sleeps: number[] = []
  return {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms)
      t += ms
    },
    sleeps,
  }
}

const REQ: LlmRequest = { system: 's', history: [], message: 'm' }
const fail = (status: number, message = '') => Object.assign(new Error(message || `lỗi ${status}`), { status })

function setup(rpm = 60) {
  const clock = fakeClock()
  const lines: string[] = []
  const ctx: PacingContext = { pacer: createPacer({ gemini: rpm, groq: rpm }, clock), clock, random: () => 0.5, stats: createStats(), log: (l) => lines.push(l) }
  return { clock, ctx, lines }
}

/** AI giả trả lần lượt theo danh sách (lỗi thì ném), đếm số lần được gọi. */
function sequence(outputs: (string | Error)[]) {
  let calls = 0
  const llm: Llm = {
    async generateJson() {
      const out = outputs[Math.min(calls++, outputs.length - 1)]
      if (out instanceof Error) throw out
      return out
    },
  }
  return { llm, calls: () => calls }
}

const GEMINI = { provider: 'gemini' as const, model: 'gemini-x' }

describe('thử lại khi nhà cung cấp quá tải', () => {
  afterEach(() => vi.restoreAllMocks())

  it('429 kèm retryDelay "7s" của Google: chờ đúng 7 giây (+ jitter ≤ 250ms) rồi thử lại, đếm 2 request thật', async () => {
    const { clock, ctx } = setup()
    const ai = sequence([fail(429, '{"details":[{"retryDelay":"7s"}]}'), '{"ok":true}'])
    expect(await pacedModel(GEMINI, ai.llm, {}, ctx).generateJson(REQ)).toBe('{"ok":true}')
    expect(clock.sleeps).toEqual([7_125])
    expect(ctx.stats).toMatchObject({ retries: 1, waitedMs: 7_125, calls: { gemini: 2, groq: 0 } })
    expect([...ctx.stats.run.used]).toEqual(['gemini-x'])
  })

  it('Groq 429 có header Retry-After: 3 → chờ 3 giây; đi qua đúng createGroqLlm của server với fetch giả', async () => {
    const { clock, ctx } = setup()
    const fetchImpl = vi.fn<typeof fetch>()
    fetchImpl.mockResolvedValueOnce(new Response('{"error":{"message":"Rate limit reached"}}', { status: 429, headers: { 'retry-after': '3' } }))
    fetchImpl.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{"bubbles":["ừ"]}' } }] }))
    const { llm, chain } = buildLiveLlm({ GROQ_API_KEY: 'gsk_khonggoithat', LLM_PROVIDER: 'groq', GROQ_MODELS: 'qwen/qwen3.8-27b' }, ctx, { fetchImpl })
    expect(chain).toEqual([{ provider: 'groq', model: 'qwen/qwen3.8-27b' }])
    expect(await llm.generateJson(REQ)).toBe('{"bubbles":["ừ"]}')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(clock.sleeps).toEqual([3_125])
    expect(ctx.stats.calls.groq).toBe(2)
  })

  it('503 không kèm thời gian chờ: backoff luỹ thừa 1.5s rồi 3s (jitter 0.75), lần ba trả lời', async () => {
    const { clock, ctx, lines } = setup()
    const ai = sequence([fail(503), fail(503), 'ok'])
    await pacedModel(GEMINI, ai.llm, {}, ctx).generateJson(REQ)
    expect(clock.sleeps).toEqual([1_500, 3_000])
    expect(lines.filter((l) => l.includes('↻'))).toHaveLength(2)
  })

  it('429 theo phút cả 5 lần (1 + 4 lần thử lại) → coi model như hết hạn mức, lần sau không gửi request nào nữa', async () => {
    const { ctx } = setup()
    const ai = sequence([fail(429, 'tokens per minute')])
    const model = pacedModel(GEMINI, ai.llm, {}, ctx)
    await expect(model.generateJson(REQ)).rejects.toMatchObject({ status: 429 })
    expect(ai.calls()).toBe(5)
    expect(ctx.stats.exhausted.has('gemini-x')).toBe(true)
    await expect(model.generateJson(REQ)).rejects.toBeInstanceOf(QuotaExhaustedError)
    expect(ai.calls()).toBe(5)
  })

  it('hết hạn mức ngày → không thử lại; hạn mức 0 → in gợi ý đổi model thay vì đoán', async () => {
    const { clock, ctx, lines } = setup()
    const ai = sequence([fail(429, 'Quota exceeded for metric: free_tier_requests, limit: 0')])
    await expect(pacedModel(GEMINI, ai.llm, {}, ctx).generateJson(REQ)).rejects.toMatchObject({ status: 429 })
    expect(ai.calls()).toBe(1)
    expect(clock.sleeps).toEqual([])
    expect(lines.join('\n')).toMatch(/hạn mức 0.*GEMINI_MODEL/)
  })

  it('lời chờ vượt trần một lượt (40 giây) → không ngủ, ghi deferredMs để chạy lại cả lần chạy sau', async () => {
    const { clock, ctx } = setup()
    const ai = sequence([fail(429, '"retryDelay":"55s"'), 'ok'])
    await expect(pacedModel(GEMINI, ai.llm, {}, ctx).generateJson(REQ)).rejects.toMatchObject({ status: 429 })
    expect(clock.sleeps).toEqual([])
    expect(ctx.stats.run.deferredMs).toBe(55_125)
    expect(ctx.stats.exhausted.size).toBe(0)
  })

  it('400 (JSON hỏng) không thử lại: ném ngay để chuỗi chuyển model như server', async () => {
    const { ctx } = setup()
    const ai = sequence([fail(400, 'json_validate_failed')])
    await expect(pacedModel(GEMINI, ai.llm, {}, ctx).generateJson(REQ)).rejects.toMatchObject({ status: 400 })
    expect(ai.calls()).toBe(1)
  })

  it('chuỗi: model đầu lỗi thì model sau trả lời, báo cáo ghi đúng model đã trả lời và tổng request thật', async () => {
    const { ctx } = setup()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const byModel: Record<string, Llm> = { 'qwen/qwen3.8-27b': sequence([fail(400)]).llm, [DEFAULT_MODEL]: sequence(['ok']).llm }
    const { llm } = buildLiveLlm({ GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g' }, ctx, { createModel: (spec) => byModel[spec.model] ?? sequence([fail(500)]).llm })
    expect(await llm.generateJson(REQ)).toBe('ok')
    expect([...ctx.stats.run.used]).toEqual([DEFAULT_MODEL])
    expect(totalCalls(ctx.stats)).toBe(2)
  })
})

describe('thứ tự chuỗi giống server', () => {
  afterEach(() => vi.restoreAllMocks())

  it('chuỗi chat trùng thứ tự createLlmFromEnv in ra (Gemini dự phòng tách thành mắt xích riêng)', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    for (const env of [
      { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g' },
      { GROQ_API_KEY: 'k', LLM_PROVIDER: 'groq' },
      { GEMINI_API_KEY: 'g', LLM_PROVIDER: 'gemini', GEMINI_MODEL: 'gemini-khac' },
      { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g', GROQ_MODELS: 'a, b' },
    ]) {
      log.mockClear()
      createLlmFromEnv(env)
      const serverNames = String(log.mock.calls[0][0]).replace('[llm] chuỗi model: ', '').split(' → ')
      expect(chatChainSpecs(env).map((s) => s.model).filter((m) => m !== FALLBACK_MODEL || serverNames.includes(m))).toEqual(serverNames)
    }
    expect(chatChainSpecs({ GEMINI_API_KEY: 'g' }).map((s) => s.model)).toEqual([DEFAULT_MODEL, FALLBACK_MODEL])
  })

  it('chuỗi đọc ảnh: Gemini trước rồi Groq, theo LLM_PROVIDER như createVisionFromEnv', () => {
    expect(visionChainSpecs({ GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k' }).map((s) => s.provider)).toEqual(['gemini', 'gemini'])
    expect(visionChainSpecs({ GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k', GROQ_VISION_MODEL: 'm' }).map((s) => s.provider)).toEqual(['gemini', 'gemini', 'groq'])
    expect(visionChainSpecs({ GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k', GROQ_VISION_MODEL: 'm', LLM_PROVIDER: 'groq' }).map((s) => s.provider)).toEqual(['groq'])
    expect(visionChainSpecs({})).toEqual([])
  })
})
