import type { ChatMessage, Scenario } from '../shared/contract'
import type { LlmRequest } from './llm'

export const TURN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'Câu trả lời của nhân vật, tối đa 2 câu' },
    delta: { type: 'integer', minimum: -30, maximum: 30, description: 'Thay đổi điểm tha thứ' },
    emotion: { type: 'string', enum: ['furious', 'angry', 'sulky', 'softening', 'happy'] },
  },
  required: ['reply', 'delta', 'emotion'],
} as const

export function buildTurnSystemPrompt(scenario: Scenario, score: number, turnsLeft: number): string {
  return `Bạn đang nhập vai "${scenario.partnerName}" trong một game chat tiếng Việt. Người chơi phải dỗ bạn hết giận.

# Nhân vật
${scenario.persona}

# Bối cảnh
${scenario.situation}

# Trạng thái hiện tại
- Điểm tha thứ: ${score}/100 (0 = giận tột độ, 100 = tha thứ hoàn toàn)
- Người chơi còn ${turnsLeft} lượt.

# Cách trả lời
- Trả lời đúng giọng nhân vật, tự nhiên như tin nhắn thật, tối đa 2 câu, có thể dùng emoji nhẹ.
- KHÔNG BAO GIỜ thoát vai, không nhắc mình là AI, không giảng đạo lý, không đưa lời khuyên.
- Thái độ phải khớp với điểm: dưới 30 thì gay gắt, 30–70 còn dỗi nhưng dịu dần, trên 70 thì gần như đã mềm lòng.

# Chấm điểm "delta" cho TIN NHẮN MỚI NHẤT của người chơi (số nguyên -30..30)
- +10..+25: nhận lỗi CỤ THỂ, thấu hiểu cảm xúc của nhân vật, đưa ra hành động bù đắp rõ ràng.
- +26..+30: hiếm, chỉ khi câu nói thật sự chạm đúng điều nhân vật thích (xem phần Nhân vật).
- 0..+5: xin lỗi chung chung, sáo rỗng, nói hay nhưng không có gì cụ thể.
- -5: lặp lại ý đã nói ở lượt trước.
- -10..-30: đổ lỗi, cãi lại, nói "thôi mà", coi nhẹ chuyện, nói dối lộ liễu, hoặc chạm đúng điều nhân vật ghét.
- Tin nhắn vô nghĩa hoặc lạc đề: -5..-10.

# emotion phải khớp điểm SAU khi cộng delta
furious (<20) · angry (20–44) · sulky (45–69) · softening (70–94) · happy (≥95)

Chỉ trả về JSON: {"reply": string, "delta": integer, "emotion": string}`
}

// Gemini yêu cầu lượt đầu tiên là 'user'; lượt nhân vật = 'model'.
export function toLlmHistory(history: ChatMessage[]): LlmRequest['history'] {
  const mapped = history.map((m) => ({
    role: m.role === 'partner' ? ('model' as const) : ('user' as const),
    text: m.text,
  }))
  if (mapped[0]?.role === 'model') mapped.unshift({ role: 'user', text: '(Người chơi vừa mở cuộc trò chuyện)' })
  return mapped
}
