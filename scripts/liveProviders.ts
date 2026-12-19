// Chuỗi model thật cho `npm run eval:live`, dựng theo ĐÚNG thứ tự của server (createLlmFromEnv, createVisionFromEnv),
// nhưng bọc từng model để: giữ nhịp gói miễn phí, thử lại khi 429/503/quá giờ, đếm request thật và ghi model nào
// đã trả lời. Gemini dự phòng (FALLBACK_MODEL) mà server gọi ngầm bên trong createGeminiLlm được tách thành một mắt
// xích riêng để cũng đi qua bộ giới hạn và hiện tên trong báo cáo.
import { createFallbackVision, createGeminiVision, createGroqVision, type VisionLlm } from '../server/ai/vision'
import { TURN_LLM_TIMEOUT_MS } from '../server/game/turnEngine'
import { createFallbackLlm, createGeminiLlm, createGroqLlm, DEFAULT_MODEL, FALLBACK_MODEL, GROQ_MODELS, type Llm } from '../server/llm'
import {
  backoffMs,
  classifyError,
  honouredDelayMs,
  isZeroQuota,
  MAX_RETRIES,
  parseRetryAfterHeader,
  retryDelayFromError,
  statusOf,
  type Clock,
  type Pacer,
  type ProviderId,
} from './evalPacing'

type Env = Record<string, string | undefined>

export interface ModelSpec {
  provider: ProviderId
  model: string
}

export const PROVIDER_LABEL: Readonly<Record<ProviderId, string>> = Object.freeze({ gemini: 'Gemini', groq: 'Groq' })

/** Mỗi request trong một lượt phiên tập phải xong trước trần 45 giây của server, kể cả thời gian chờ thử lại. */
export const CALL_BUDGET_MS = TURN_LLM_TIMEOUT_MS - 5_000

/** Chuỗi chat như createLlmFromEnv: model Groq đầu → Gemini (chính, dự phòng) → các model Groq còn lại. */
export function chatChainSpecs(env: Env): ModelSpec[] {
  const only = env.LLM_PROVIDER
  const groqModels = env.GROQ_API_KEY && only !== 'gemini' ? (env.GROQ_MODELS ? env.GROQ_MODELS.split(',').map((m) => m.trim()) : GROQ_MODELS) : []
  const groq = groqModels.map((model): ModelSpec => ({ provider: 'groq', model }))
  const geminiModel = env.GEMINI_MODEL || DEFAULT_MODEL
  const gemini: ModelSpec[] =
    env.GEMINI_API_KEY && only !== 'groq'
      ? [geminiModel, FALLBACK_MODEL].filter((m, i, all) => all.indexOf(m) === i).map((model) => ({ provider: 'gemini', model }))
      : []
  return [...groq.slice(0, 1), ...gemini, ...groq.slice(1)]
}

/** Chuỗi đọc ảnh như createVisionFromEnv: hai model Gemini, rồi Groq khi có chỉ định GROQ_VISION_MODEL. */
export function visionChainSpecs(env: Env): ModelSpec[] {
  const chain: ModelSpec[] = []
  if (env.GEMINI_API_KEY && env.LLM_PROVIDER !== 'groq') {
    for (const model of new Set([env.GEMINI_VISION_MODEL || DEFAULT_MODEL, FALLBACK_MODEL])) chain.push({ provider: 'gemini', model })
  }
  if (env.GROQ_API_KEY && env.GROQ_VISION_MODEL && env.LLM_PROVIDER !== 'gemini') chain.push({ provider: 'groq', model: env.GROQ_VISION_MODEL })
  return chain
}

export const keyOf = (env: Env, provider: ProviderId) => (provider === 'gemini' ? env.GEMINI_API_KEY : env.GROQ_API_KEY) ?? ''

/** Số đo của cả lần chạy; `run` đặt lại trước mỗi lần chạy một ca. */
export interface LiveStats {
  /** request thật đã gửi (gồm thử lại và chuyển model), theo nhà cung cấp */
  calls: Record<ProviderId, number>
  retries: number
  waitedMs: number
  /** model đã dùng hết hạn mức (hoặc không có hạn mức miễn phí): không gửi thêm request nào tới nó */
  exhausted: Set<string>
  run: { used: Set<string>; deferredMs: number }
}

export function createStats(): LiveStats {
  return { calls: { gemini: 0, groq: 0 }, retries: 0, waitedMs: 0, exhausted: new Set(), run: { used: new Set(), deferredMs: 0 } }
}

export const totalCalls = (stats: LiveStats) => stats.calls.gemini + stats.calls.groq

export class QuotaExhaustedError extends Error {
  readonly status = 429
  readonly model: string
  constructor(model: string) {
    super(`${model}: hết hạn mức, không gửi thêm request`)
    this.name = 'QuotaExhaustedError'
    this.model = model
  }
}

export interface PacingContext {
  pacer: Pacer
  clock: Clock
  random: () => number
  stats: LiveStats
  log: (line: string) => void
  budgetMs?: number
}

/** Retry-After của request lỗi gần nhất (Groq: đọc từ header qua fetch bọc ngoài; Gemini SDK không giữ header). */
export interface RetryHint {
  headerMs?: number
}

/**
 * Bọc một model: chờ lượt của nhà cung cấp, gửi, thử lại tối đa MAX_RETRIES lần khi 429/503/quá giờ.
 * Hết hạn mức ngày (hoặc 429 sau mọi lần thử) → đánh dấu model hết hạn mức và ném lỗi để chuỗi chuyển model như server.
 * Lời chờ vượt ngân sách của request → ghi `deferredMs` để lần chạy đó được chạy lại sau khi chờ.
 */
export function pacedModel(spec: ModelSpec, llm: Llm, hint: RetryHint, ctx: PacingContext): Llm {
  const { pacer, clock, random, stats, log } = ctx
  const budgetMs = ctx.budgetMs ?? CALL_BUDGET_MS
  return {
    async generateJson(req) {
      if (stats.exhausted.has(spec.model)) throw new QuotaExhaustedError(spec.model)
      const startedAt = clock.now()
      for (let attempt = 0; ; attempt++) {
        await pacer.acquire(spec.provider)
        stats.calls[spec.provider]++
        hint.headerMs = undefined
        try {
          const out = await llm.generateJson(req)
          stats.run.used.add(spec.model)
          return out
        } catch (err) {
          const kind = classifyError(err)
          const status = statusOf(err) ?? (err as Error).name
          if (kind === 'fatal') throw err
          if (kind === 'daily' || (attempt >= MAX_RETRIES && statusOf(err) === 429)) {
            stats.exhausted.add(spec.model)
            log(
              isZeroQuota(err)
                ? `  ⛔ ${spec.model}: nhà cung cấp báo hạn mức 0 — model này có thể không nằm trong gói miễn phí của key. Đổi model (GEMINI_MODEL / GROQ_MODELS) rồi chạy lại.`
                : `  ⛔ ${spec.model}: hết hạn mức (${status}), không gửi thêm request tới model này.`,
            )
            throw err
          }
          if (attempt >= MAX_RETRIES) throw err
          const providerMs = retryDelayFromError(err, hint.headerMs)
          const delay = providerMs !== undefined ? honouredDelayMs(providerMs, random) : backoffMs(attempt, random)
          if (clock.now() - startedAt + delay > budgetMs) {
            stats.run.deferredMs = Math.max(stats.run.deferredMs, delay)
            log(`  ⏸ ${spec.model}: ${status}, phải chờ ${Math.ceil(delay / 1000)} giây — quá trần một lượt, để lần chạy này chạy lại sau.`)
            throw err
          }
          stats.retries++
          stats.waitedMs += delay
          log(`  ↻ ${spec.model}: ${status}, chờ ${Math.ceil(delay / 1000)} giây rồi thử lại (lần ${attempt + 1}/${MAX_RETRIES})`)
          await clock.sleep(delay)
        }
      }
    },
  }
}

export interface ModelFactories {
  /** dựng một model chat thật; test thay bằng AI giả. `fetchImpl` đã bọc để đọc Retry-After (Groq). */
  createModel?: (spec: ModelSpec, apiKey: string, fetchImpl: typeof fetch) => Llm
  createVisionModel?: (spec: ModelSpec, apiKey: string) => VisionLlm
  fetchImpl?: typeof fetch
}

function defaultCreateModel(spec: ModelSpec, apiKey: string, fetchImpl: typeof fetch): Llm {
  // fallback = chính nó: tắt model dự phòng ngầm của createGeminiLlm, vì chuỗi ở đây đã có mắt xích riêng cho nó.
  return spec.provider === 'gemini' ? createGeminiLlm(apiKey, spec.model, spec.model) : createGroqLlm(apiKey, spec.model, fetchImpl)
}

function defaultCreateVisionModel(spec: ModelSpec, apiKey: string): VisionLlm {
  return spec.provider === 'gemini' ? createGeminiVision(apiKey, spec.model) : createGroqVision(apiKey, spec.model)
}

/** Chuỗi chat thật đã bọc nhịp, thử lại và đếm. */
export function buildLiveLlm(env: Env, ctx: PacingContext, factories: ModelFactories = {}): { llm: Llm; chain: ModelSpec[] } {
  const chain = chatChainSpecs(env)
  const create = factories.createModel ?? defaultCreateModel
  const baseFetch = factories.fetchImpl ?? fetch
  const llm = createFallbackLlm(
    chain.map((spec) => {
      const hint: RetryHint = {}
      const fetchImpl: typeof fetch = async (input, init) => {
        const res = await baseFetch(input, init)
        if (!res.ok) hint.headerMs = parseRetryAfterHeader(res.headers.get('retry-after'), ctx.clock.now())
        return res
      }
      return { name: spec.model, llm: pacedModel(spec, create(spec, keyOf(env, spec.provider), fetchImpl), hint, ctx) }
    }),
  )
  return { llm, chain }
}

/**
 * Chuỗi đọc ảnh cho ca 15 và 16: chỉ đếm, KHÔNG chờ bên trong (ca 16 đo giờ). Người gọi giữ chỗ trong bộ giới hạn
 * cho từng model bằng `reserve()` trước khi bắt đầu đo.
 */
export function buildCountedVision(env: Env, ctx: PacingContext, factories: ModelFactories = {}) {
  const chain = visionChainSpecs(env)
  const create = factories.createVisionModel ?? defaultCreateVisionModel
  const vision =
    chain.length === 0
      ? null
      : createFallbackVision(
          chain.map((spec) => {
            const inner = create(spec, keyOf(env, spec.provider))
            return {
              name: spec.model,
              vision: {
                isMock: inner.isMock,
                async readImage(req) {
                  ctx.stats.calls[spec.provider]++
                  const raw = await inner.readImage(req)
                  ctx.stats.run.used.add(spec.model)
                  return raw
                },
              } satisfies VisionLlm,
            }
          }),
        )
  const reserve = async () => {
    for (const spec of chain) await ctx.pacer.acquire(spec.provider)
  }
  return { vision, chain, reserve }
}
