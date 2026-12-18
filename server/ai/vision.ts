import { GoogleGenAI } from '@google/genai'
import { DEFAULT_MODEL, FALLBACK_MODEL, type ModelSuccess } from '../llm'

// Đọc ảnh chụp đoạn chat (v3.0 W2, 7A). Chuỗi dự phòng: Gemini → model đọc ảnh của Groq → 503 để FE mở ô dán chữ.
// Ảnh chỉ đi qua đây trong bộ nhớ: không ghi file, không ghi log (kể cả khi lỗi chỉ in mã lỗi).

export interface VisionRequest {
  system: string
  prompt: string
  image: { base64: string; mimeType: string }
  jsonSchema: unknown
  accepts?: (raw: string) => boolean
}

export interface VisionLlm {
  /** true = đọc giả tất định (LLM_MODE=mock): kết quả đánh dấu source 'mock' */
  readonly isMock?: boolean
  readImage(req: VisionRequest): Promise<string>
}

/** Mỗi model đọc ảnh tối đa chừng này; quá thì coi như lỗi và thử model sau. */
export const VISION_TIMEOUT_MS = 12_000
/** Groq nhận ảnh base64 tối đa 4MB (tài liệu Groq Vision); ảnh to hơn bỏ qua Groq, đi thẳng tới ô dán chữ. */
const GROQ_MAX_IMAGE_BYTES = 4 * 1024 * 1024
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'

const tooBig = () => Object.assign(new Error('ảnh quá lớn cho model này'), { status: 413 })

export function createGeminiVision(apiKey: string, model: string): VisionLlm {
  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta', httpOptions: { retryOptions: { attempts: 1 } } })
  return {
    async readImage({ system, prompt, image, jsonSchema }) {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: image.mimeType, data: image.base64 } }, { text: prompt }] }],
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseJsonSchema: jsonSchema,
          temperature: 0.2,
          abortSignal: AbortSignal.timeout(VISION_TIMEOUT_MS),
        },
      })
      return res.text ?? ''
    },
  }
}

export function createGroqVision(apiKey: string, model: string, fetchImpl: typeof fetch = fetch): VisionLlm {
  return {
    async readImage({ system, prompt, image }) {
      if ((image.base64.length * 3) / 4 > GROQ_MAX_IMAGE_BYTES) throw tooBig()
      const res = await fetchImpl(GROQ_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: system },
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
              ],
            },
          ],
          // Model đọc ảnh của Groq chưa chắc hỗ trợ json_schema strict: xin JSON thường rồi kiểm ở route.
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
      })
      if (!res.ok) throw Object.assign(new Error(`groq vision ${res.status}`), { status: res.status })
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
      return data.choices?.[0]?.message?.content ?? ''
    },
  }
}

/** Thử lần lượt; lỗi bất kỳ (429, 503, quá giờ, ảnh quá to) → model sau. Hết chuỗi thì ném lỗi cuối. */
export function createFallbackVision(chain: { name: string; vision: VisionLlm }[], onSuccess?: ModelSuccess): VisionLlm {
  return {
    isMock: chain.length > 0 && chain.every((c) => c.vision.isMock),
    async readImage(req) {
      let lastErr: unknown = new Error('không có model đọc ảnh')
      for (const { name, vision } of chain) {
        try {
          const start = performance.now()
          const raw = await vision.readImage(req)
          if (req.accepts && !req.accepts(raw)) throw new Error('không có tin nhắn')
          onSuccess?.(name, Math.round(performance.now() - start))
          return raw
        } catch (err) {
          lastErr = err
          // Chỉ in mã lỗi: thông báo lỗi của nhà cung cấp có thể chép lại một phần yêu cầu.
          console.warn(`[vision] ${name} lỗi (${(err as { status?: number }).status ?? (err as Error).name}) -> thử model sau`)
        }
      }
      throw lastErr
    },
  }
}

/** Kết quả đọc giả cố định cho dev không có key, e2e và CI: Lan dỗi vì trả lời muộn, 3 tin + 1 dòng giờ ở giữa. */
export const MOCK_VISION_RESULT = Object.freeze({
  partnerName: 'Lan',
  partnerFeeling: 'đang dỗi',
  reason: 'bạn trả lời tin nhắn quá muộn',
  subtext: 'Lan không giận chuyện bận, Lan muốn biết mình vẫn được ưu tiên.',
  chatLang: 'vi',
  bubbles: [
    { side: 'left', xRatio: 0.3, text: 'Sao giờ mới trả lời?' },
    { side: 'center', xRatio: 0.5, text: '21:04' },
    { side: 'right', xRatio: 0.75, text: 'Xin lỗi, hôm nay mình bận quá' },
    { side: 'left', xRatio: 0.3, text: 'Lúc nào cũng bận.' },
  ],
  profile: {
    avatar: '🙂',
    roleOrJob: 'bạn thân',
    likes: ['được hỏi han'],
    dislikes: ['bị bỏ quên'],
    commStyle: 'accommodator',
    description: 'Bạn thân, hay dỗi khi bị trả lời muộn.',
    secretWish: 'muốn được nhắn trước mỗi khi bận',
  },
})

export function createMockVision(): VisionLlm {
  return { isMock: true, readImage: async () => JSON.stringify(MOCK_VISION_RESULT) }
}

/**
 * LLM_MODE=mock → đọc giả. Có key thì Gemini trước (blueprint 7A: Gemini Vision → model dự phòng), rồi Groq.
 * Không có key nào → null: route trả 503 ngay để FE mở ô dán chữ.
 */
export function createVisionFromEnv(env: Record<string, string | undefined> = process.env, onSuccess?: ModelSuccess): VisionLlm | null {
  if (env.LLM_MODE === 'mock') return createMockVision()
  const chain: { name: string; vision: VisionLlm }[] = []
  if (env.GEMINI_API_KEY && env.LLM_PROVIDER !== 'groq') {
    for (const model of new Set([env.GEMINI_VISION_MODEL || DEFAULT_MODEL, FALLBACK_MODEL])) {
      chain.push({ name: model, vision: createGeminiVision(env.GEMINI_API_KEY, model) })
    }
  }
  if (env.GROQ_API_KEY && env.GROQ_VISION_MODEL && env.LLM_PROVIDER !== 'gemini') {
    const model = env.GROQ_VISION_MODEL
    chain.push({ name: model, vision: createGroqVision(env.GROQ_API_KEY, model) })
  }
  return chain.length > 0 ? createFallbackVision(chain, onSuccess) : null
}
