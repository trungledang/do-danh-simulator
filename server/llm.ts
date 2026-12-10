import { GoogleGenAI } from '@google/genai'

// Lớp mỏng bọc LLM để: (1) đổi model dễ, (2) test không cần gọi API thật.
export interface LlmRequest {
  system: string
  history: { role: 'user' | 'model'; text: string }[]
  message: string
  jsonSchema?: unknown // JSON Schema cho output có cấu trúc
}

export interface Llm {
  generateJson(req: LlmRequest): Promise<string>
}

// Đo 2026-12-10: gemini-3.5-flash (thinking mặc định) ~55s/lượt -> quá chậm cho chat.
// 3.5-flash-lite ~1.6s. Khi model chính quá tải (503/429) thì thử model dự phòng.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
export const FALLBACK_MODEL = 'gemini-2.5-flash-lite'

function isOverloaded(err: unknown): boolean {
  const status = (err as { status?: number })?.status
  return status === 503 || status === 429
}

export function createGeminiLlm(apiKey: string, model: string, fallback = FALLBACK_MODEL): Llm {
  // v1beta: SDK 3.9 mặc định v1, nơi systemInstruction không chạy với 2.5-flash-lite (lỗi 400)
  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' })
  return {
    async generateJson(req) {
      try {
        return await callModel(ai, model, req)
      } catch (err) {
        if (!isOverloaded(err) || fallback === model) throw err
        console.warn(`[llm] ${model} quá tải -> thử ${fallback}`)
        return callModel(ai, fallback, req)
      }
    },
  }
}

async function callModel(
  ai: GoogleGenAI,
  model: string,
  { system, history, message, jsonSchema }: LlmRequest,
): Promise<string> {
    const res = await ai.models.generateContent({
      model,
      contents: [
        ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
        { role: 'user', parts: [{ text: message }] },
      ],
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        ...(jsonSchema ? { responseJsonSchema: jsonSchema } : {}),
        temperature: 0.9,
      },
    })
    return res.text ?? ''
}

// Mock tất định: dùng cho dev không có key, e2e test và CI.
export function createMockLlm(): Llm {
  return {
    async generateJson({ message, jsonSchema }) {
      if (JSON.stringify(jsonSchema ?? {}).includes('suggestion')) {
        return JSON.stringify({ suggestion: '[mock] Em xin lỗi, em sẽ sửa sai ngay.', why: '[mock] Nhận lỗi cụ thể luôn ăn điểm.' })
      }
      // "xin lỗi" = lời dỗ hoàn hảo (thắng sau 4 lượt), còn lại = coi nhẹ chuyện
      const sorry = /xin lỗi|sorry|thương|yêu/i.test(message)
      return JSON.stringify({
        signals: sorry
          ? { responsibility: 2, empathy: 2, repair: 2, respect: 1 }
          : { minimize: true },
        reply: sorry ? '[mock] Thôi được, nói tiếp đi...' : '[mock] Nói vậy mà nghe được à?',
      })
    },
  }
}

export function createLlmFromEnv(env = process.env): Llm {
  if (env.LLM_MODE === 'mock' || !env.GEMINI_API_KEY) {
    if (env.LLM_MODE !== 'mock') console.warn('[llm] GEMINI_API_KEY trống -> dùng mock LLM')
    return createMockLlm()
  }
  return createGeminiLlm(env.GEMINI_API_KEY, env.GEMINI_MODEL ?? DEFAULT_MODEL)
}
