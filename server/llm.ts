import { GoogleGenAI, ThinkingLevel } from '@google/genai'

// Lớp mỏng bọc LLM để: (1) đổi model dễ, (2) test không cần gọi API thật.
export interface LlmRequest {
  system: string
  history: { role: 'user' | 'model'; text: string }[]
  message: string
  /** Kiểm kết quả ngay trong vòng thử model, theo đúng pha gọi. */
  accepts?: (raw: string) => boolean
  jsonSchema?: unknown // JSON Schema cho output có cấu trúc
  /** v3.0: ProviderRouter đặt theo vai (Judge lạnh, Actor nóng). Không có = DEFAULT_TEMPERATURE như v2 */
  temperature?: number
}

export const DEFAULT_TEMPERATURE = 0.9

export interface Llm {
  generateJson(req: LlmRequest): Promise<string>
}

// Đo bằng prompt lượt thật trên v1beta, xem DECISIONS.md.
export const DEFAULT_MODEL = 'gemini-3.1-flash-lite'
export const FALLBACK_MODEL = 'gemini-3-flash-preview'

export type ModelSuccess = (name: string, ms: number) => void

export function createGeminiLlm(apiKey: string, model: string, fallback = FALLBACK_MODEL, onSuccess?: ModelSuccess): Llm {
  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta', httpOptions: { retryOptions: { attempts: 1 } } })
  return createFallbackLlm([...new Set([model, fallback])].map((name) => ({
    name,
    llm: { generateJson: (req) => callModel(ai, name, req) },
  })), onSuccess)
}

async function callModel(
  ai: GoogleGenAI,
  model: string,
  { system, history, message, jsonSchema, temperature }: LlmRequest,
): Promise<string> {
    const res = await ai.models.generateContent({
      model,
      contents: [
        ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
        { role: 'user', parts: [{ text: message }] },
      ],
      config: {
        systemInstruction: system,
        abortSignal: AbortSignal.timeout(8000),
        ...(model === DEFAULT_MODEL || model === FALLBACK_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
        responseMimeType: 'application/json',
        ...(jsonSchema ? { responseJsonSchema: jsonSchema } : {}),
        temperature: temperature ?? DEFAULT_TEMPERATURE,
      },
    })
    return res.text ?? ''
}

// Mock tất định: dùng cho dev không có key, e2e test và CI. Trả đúng dạng v3 (safetyCrisis, signals, evidence, bubbles).
/** AI giả cho Autopsy: mỗi tin một mục 'mixed' / lewicki, giải thích "[mock] Giải thích lượt N" (N = index + 1). */
function mockAutopsy(message: string) {
  let turns: { index: number; text: string }[] = []
  const start = message.indexOf('<<<TRANSCRIPT\n')
  const end = message.lastIndexOf('\nTRANSCRIPT>>>')
  try {
    const data = JSON.parse(message.slice(start + '<<<TRANSCRIPT\n'.length, end)) as { turns?: unknown }
    if (Array.isArray(data.turns)) turns = data.turns.filter((t): t is { index: number; text: string } => typeof t?.index === 'number' && typeof t?.text === 'string')
  } catch {
    /* khung hỏng: trả danh sách rỗng, route coi là AI lỗi */
  }
  return {
    turns: turns.map((t) => ({
      index: t.index,
      verdict: 'mixed',
      principle: 'lewicki',
      why: `[mock] Giải thích lượt ${t.index + 1}`,
      rewrite: `[mock] Viết lại: ${[...t.text].slice(0, 200).join('')}`,
    })),
    keyLesson: '[mock] Bài học chính',
  }
}

/** Như prompt thật yêu cầu: tín hiệu mức 2 và lời buộc tội khinh miệt đều kèm câu trích. */
function mockEvidence(message: string, isSorry: boolean, isRude: boolean) {
  const signals = isRude ? ['contempt'] : isSorry ? ['responsibility', 'empathy', 'repair'] : []
  return signals.map((signal) => ({ signal, quote: message }))
}

export function createMockLlm(): Llm {
  return {
    async generateJson({ message, jsonSchema }) {
      const schema = JSON.stringify(jsonSchema ?? {})
      // W4 /api/rehearsal/autopsy (schema có "keyLesson"): đọc lại các tin trong khung TRANSCRIPT (autopsyPrompt.ts).
      // e2e dựa vào đúng các chuỗi này: giữ tất định.
      if (schema.includes('"keyLesson"')) return JSON.stringify(mockAutopsy(message))
      // W3 /api/presend (schema có "forecast"; phải xét TRƯỚC Quân sư vì schema này cũng có chữ "suggestions").
      // e2e dựa vào đúng các chuỗi này: giữ tất định.
      if (schema.includes('"forecast"')) {
        const isSorry = /xin lỗi|sorry|thương|yêu/i.test(message)
        const isRude = /đồ điên|cút/i.test(message)
        const signals = isRude ? { contempt: true, minimize: true, respect: -1 } : isSorry ? { responsibility: 2, empathy: 2, repair: 2, respect: 1 } : { minimize: true }
        const evidence = mockEvidence(message, isSorry, isRude)
        return JSON.stringify({
          safetyCrisis: 'none',
          signals,
          evidence,
          highlights: [],
          forecast: isSorry ? '[mock] Người nhận sẽ thấy bạn thật lòng.' : '[mock] Người nhận dễ thấy bị coi nhẹ.',
          suggestions: [`[mock] Bản sửa 1: ${message}`, `[mock] Bản sửa 2: ${message}`],
        })
      }
      if (schema.includes('suggestion')) {
        return JSON.stringify({ suggestion: '[mock] Em xin lỗi, em sẽ sửa sai ngay.', why: '[mock] Nhận lỗi cụ thể luôn ăn điểm.' })
      }
      const sorry = /xin lỗi|sorry|thương|yêu/i.test(message)
      const rude = /đồ điên|cút/i.test(message)
      const bubbles = rude
        ? ['[mock] Block.']
        : sorry
          ? ['[mock] Thôi được.', '[mock] Nói tiếp đi...']
          : ['[mock] Nói vậy mà nghe được à?']
      if (!schema.includes('signals')) return JSON.stringify({ bubbles }) // pha nhập vai của gói Pro
      // "xin lỗi" = lời dỗ hoàn hảo (thắng sau 4 lượt), "đồ điên/cút" = block, còn lại = coi nhẹ chuyện
      const signals = rude
        ? { contempt: true, minimize: true, respect: -1 }
        : sorry
          ? { responsibility: 2, empathy: 2, repair: 2, respect: 1 }
          : { minimize: true }
      const evidence = mockEvidence(message, sorry, rude)
      // W3: lượt email có thêm highlights (để trống: e2e chỉ dựa vào luật code của X-Ray, tất định)
      if (schema.includes('"highlights"')) return JSON.stringify({ safetyCrisis: 'none', signals, evidence, highlights: [], bubbles })
      return JSON.stringify({ safetyCrisis: 'none', signals, evidence, bubbles })
    },
  }
}

// ───────────── Groq (OpenAI-compatible) ─────────────
// Đo 2026-12-10 với prompt thật (xem DECISIONS.md):
// - qwen/qwen3.8-27b (reasoning none): tiếng Việt tự nhiên nhất, chấm signals đúng, ~1-1.8s, ~1.9k token/lượt
// - openai/gpt-oss-120b: nhanh nhưng tiếng Việt kém (sai xưng hô), chấm lệch; gpt-oss-20b kém hơn nữa
// Free tier giới hạn ~8k token/PHÚT cho MỖI model -> xếp chuỗi nhiều model để cộng dồn quota.
export const GROQ_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'

// qwen bật suy luận thì trả JSON hỏng (json_validate_failed); gpt-oss bắt buộc có suy luận -> 'low'.
function reasoningEffort(model: string): string | undefined {
  if (model.startsWith('qwen/')) return 'none'
  if (model.startsWith('openai/gpt-oss')) return 'low'
  return undefined
}

export function createGroqLlm(apiKey: string, model: string, fetchImpl: typeof fetch = fetch): Llm {
  return { generateJson: (req) => callGroq(fetchImpl, apiKey, model, req) }
}

/** Nhãn lỗi cho log: chỉ mã số hoặc tên loại, không in thông báo thô của nhà cung cấp. */
function failureLabel(err: unknown): string {
  const { status, name, message } = (err ?? {}) as { status?: number; name?: string; message?: string }
  if (status) return String(status)
  if (name === 'TimeoutError' || name === 'AbortError') return 'quá giờ'
  return message === 'output hỏng' ? message : 'output hoặc kết nối'
}

// Thử lần lượt; lỗi bất kỳ (quota 429, quá tải 503, JSON hỏng 400, timeout) -> model tiếp theo.
export function createFallbackLlm(chain: { name: string; llm: Llm }[], onSuccess?: ModelSuccess): Llm {
  return {
    async generateJson(req) {
      let lastErr: unknown
      for (const { name, llm } of chain) {
        try {
          const start = performance.now()
          const raw = await llm.generateJson(req)
          if (req.accepts && !req.accepts(raw)) throw new Error('output hỏng')
          onSuccess?.(name, Math.round(performance.now() - start))
          return raw
        } catch (err) {
          lastErr = err
          console.warn(`[llm] ${name} lỗi (${failureLabel(err)}) -> thử model sau`)
        }
      }
      throw lastErr
    },
  }
}

// Groq strict sinh key theo thứ tự CHỮ CÁI (đo 2026-12-19 với qwen: bubbles → evidence → safetyCrisis → signals), nên nhân vật
// diễn trước khi chấm và evidence thường rỗng. Đánh số key tầng ngoài để giữ thứ tự của schema, nhận về thì bỏ số.
const ORDER_PREFIX = /^p\d{2}_/

function orderSchema(schema: unknown): { schema: unknown; isOrdered: boolean } {
  const s = schema as { properties?: Record<string, unknown>; required?: string[] } | null
  const keys = Object.keys(s?.properties ?? {})
  if (!s?.properties || keys.length < 2) return { schema, isOrdered: false }
  const named = new Map(keys.map((key, i) => [key, `p${String(i).padStart(2, '0')}_${key}`]))
  const properties = Object.fromEntries(keys.map((key) => [named.get(key)!, s.properties![key]]))
  return { schema: { ...s, properties, ...(s.required && { required: s.required.map((key) => named.get(key) ?? key) }) }, isOrdered: true }
}

function restoreKeys(raw: string): string {
  try {
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return raw
    return JSON.stringify(Object.fromEntries(Object.entries(data).map(([key, value]) => [key.replace(ORDER_PREFIX, ''), value])))
  } catch {
    return raw // JSON hỏng: để bước kiểm phía sau loại và thử model kế
  }
}

async function callGroq(
  fetchImpl: typeof fetch,
  apiKey: string,
  model: string,
  { system, history, message, jsonSchema, temperature }: LlmRequest,
): Promise<string> {
  const ordered = jsonSchema ? orderSchema(jsonSchema) : null
  const res = await fetchImpl(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: temperature ?? DEFAULT_TEMPERATURE,
      reasoning_effort: reasoningEffort(model),
      messages: [
        { role: 'system', content: system },
        ...history.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })),
        { role: 'user', content: message },
      ],
      response_format: ordered
        ? { type: 'json_schema', json_schema: { name: 'output', strict: true, schema: ordered.schema } }
        : { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    throw Object.assign(new Error(`groq ${res.status}`), { status: res.status })
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const content = data.choices?.[0]?.message?.content ?? ''
  return ordered?.isOrdered ? restoreKeys(content) : content
}

// Chuỗi model theo key có sẵn: Gemini → các model Groq.
// GROQ_MODELS (phân tách dấu phẩy) để đổi danh sách Groq.
// LLM_PROVIDER=groq|gemini để chỉ dùng một bên. Không có key -> mock.
export function createLlmFromEnv(env: Record<string, string | undefined> = process.env, onSuccess?: ModelSuccess): Llm {
  if (env.LLM_MODE === 'mock') return createMockLlm()
  const only = env.LLM_PROVIDER
  const chain: { name: string; llm: Llm }[] = []
  const groq =
    env.GROQ_API_KEY && only !== 'gemini'
      ? (env.GROQ_MODELS ? env.GROQ_MODELS.split(',').map((m) => m.trim()) : GROQ_MODELS).map((m) => ({
          name: m,
          llm: createGroqLlm(env.GROQ_API_KEY!, m),
        }))
      : []
  const geminiModel = env.GEMINI_MODEL || DEFAULT_MODEL
  const gemini =
    env.GEMINI_API_KEY && only !== 'groq' ? [{ name: geminiModel, llm: createGeminiLlm(env.GEMINI_API_KEY, geminiModel, FALLBACK_MODEL, onSuccess) }] : []
  // Đo lại 2026-12-19 trên tin có nhãn (DECISIONS.md): Gemini chấm đúng hơn và ít lỗi hơn qwen; gpt-oss chỉ để chữa cháy.
  chain.push(...gemini, ...groq)
  if (chain.length === 0) {
    console.warn('[llm] không có API key -> dùng mock LLM')
    return createMockLlm()
  }
  console.log(`[llm] chuỗi model: ${chain.map((c) => c.name).join(' → ')}`)
  return createFallbackLlm(chain, (name, ms) => {
    if (name !== geminiModel) onSuccess?.(name, ms)
  })
}
