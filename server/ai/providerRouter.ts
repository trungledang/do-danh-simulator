import type { Tier } from '../billing/entitlements'
import {
  createFallbackLlm,
  createGeminiLlm,
  createGroqLlm,
  createLlmFromEnv,
  createMockLlm,
  DEFAULT_MODEL,
  GROQ_MODELS,
  type Llm,
} from '../llm'

// ProviderRouter (v3.0 W0, blueprint §4.1 và §6.7): chọn model theo gói, không để route hay luật game biết model nào.
// - free: chuỗi xoay vòng miễn phí hiện có (Groq → Gemini → gpt-oss), MỘT lần gọi "chấm rồi nhập vai".
// - pro: chuỗi trả phí nếu có cấu hình (PRO_*), tách Judge (lạnh) và Actor (nóng) thành hai lần gọi.
// - BYOK: người dùng pro tự mang key; key chỉ sống trong request, KHÔNG lưu, KHÔNG log.

export type Pipeline = 'single' | 'dual'
export type AiRole = 'combined' | 'judge' | 'actor' | 'advisor'

// Nhiệt độ theo vai (blueprint §4.1). Judge lạnh để chấm ổn định; Actor nóng để nhập vai tự nhiên.
export const ROLE_TEMPERATURE: Readonly<Record<AiRole, number>> = Object.freeze({
  combined: 0.55,
  judge: 0.1,
  actor: 0.85,
  advisor: 0.7,
})

export interface TierLlms {
  pipeline: Pipeline
  /** single: một lần gọi vừa chấm vừa trả lời */
  combined: Llm
  judge: Llm
  actor: Llm
  advisor: Llm
}

export interface ProviderRouter {
  forTier(tier: Tier, opts?: { byokKey?: string | null }): TierLlms
}

/** Đặt nhiệt độ mặc định cho một vai; request tự ghi nhiệt độ thì giữ của request. */
export function withTemperature(llm: Llm, temperature: number): Llm {
  return { generateJson: (req) => llm.generateJson({ ...req, temperature: req.temperature ?? temperature }) }
}

export type ByokProvider = 'groq' | 'gemini'

// Chỉ nhận đúng dạng key của hai nhà cung cấp đang hỗ trợ, để không gửi chuỗi lạ ra ngoài.
const BYOK_FORMAT: Record<ByokProvider, RegExp> = {
  groq: /^gsk_[A-Za-z0-9]{20,120}$/,
  gemini: /^AIza[A-Za-z0-9_-]{30,60}$/,
}

export function detectByokProvider(key: string): ByokProvider | null {
  for (const p of Object.keys(BYOK_FORMAT) as ByokProvider[]) if (BYOK_FORMAT[p].test(key.trim())) return p
  return null
}

export interface ProviderRouterDeps {
  free: Llm
  /** null = chưa cấu hình model trả phí: pro dùng chung chuỗi free nhưng vẫn tách Judge/Actor */
  pro?: Llm | null
  /** Dựng Llm từ key của người dùng; null = key sai dạng */
  createByokLlm?: (key: string) => Llm | null
}

function rolesOf(base: Llm, pipeline: Pipeline): TierLlms {
  return {
    pipeline,
    combined: withTemperature(base, ROLE_TEMPERATURE.combined),
    judge: withTemperature(base, ROLE_TEMPERATURE.judge),
    actor: withTemperature(base, ROLE_TEMPERATURE.actor),
    advisor: withTemperature(base, ROLE_TEMPERATURE.advisor),
  }
}

export function createProviderRouter({ free, pro = null, createByokLlm }: ProviderRouterDeps): ProviderRouter {
  return {
    forTier(tier, opts = {}) {
      if (tier !== 'pro') return rolesOf(free, 'single')
      const paid = pro ?? free
      const byok = opts.byokKey && createByokLlm ? createByokLlm(opts.byokKey) : null
      // Key của người dùng lỗi hay hết quota thì vẫn chơi tiếp bằng chuỗi của server.
      const base = byok ? createFallbackLlm([{ name: 'byok', llm: byok }, { name: 'server', llm: paid }]) : paid
      return rolesOf(base, 'dual')
    },
  }
}

export function createByokLlmFactory(fetchImpl: typeof fetch = fetch): (key: string) => Llm | null {
  return (rawKey) => {
    const key = rawKey.trim()
    const provider = detectByokProvider(key)
    if (provider === 'groq') return createFallbackLlm(GROQ_MODELS.map((m) => ({ name: `byok:${m}`, llm: createGroqLlm(key, m, fetchImpl) })))
    if (provider === 'gemini') return createGeminiLlm(key, process.env.GEMINI_MODEL || DEFAULT_MODEL)
    return null
  }
}

/**
 * Chuỗi pro từ biến môi trường: PRO_GROQ_MODELS (phân tách dấu phẩy, dùng GROQ_API_KEY)
 * và/hoặc PRO_GEMINI_MODEL (dùng GEMINI_API_KEY). Không cấu hình = null.
 */
export function createProLlmFromEnv(env: Record<string, string | undefined>): Llm | null {
  if (env.LLM_MODE === 'mock') return null
  const chain: { name: string; llm: Llm }[] = []
  if (env.PRO_GEMINI_MODEL && env.GEMINI_API_KEY) {
    chain.push({ name: env.PRO_GEMINI_MODEL, llm: createGeminiLlm(env.GEMINI_API_KEY, env.PRO_GEMINI_MODEL) })
  }
  if (env.PRO_GROQ_MODELS && env.GROQ_API_KEY) {
    for (const m of env.PRO_GROQ_MODELS.split(',').map((x) => x.trim()).filter(Boolean)) {
      chain.push({ name: m, llm: createGroqLlm(env.GROQ_API_KEY, m) })
    }
  }
  return chain.length ? createFallbackLlm(chain) : null
}

export function createProviderRouterFromEnv(env: Record<string, string | undefined> = process.env): ProviderRouter {
  const isMock = env.LLM_MODE === 'mock'
  return createProviderRouter({
    free: createLlmFromEnv(env),
    pro: createProLlmFromEnv(env),
    // Chế độ mock (e2e, CI) không bao giờ gọi ra ngoài, kể cả với key người dùng.
    createByokLlm: isMock ? () => createMockLlm() : createByokLlmFactory(),
  })
}
