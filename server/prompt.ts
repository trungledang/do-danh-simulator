import type { ChatMessage, Scenario } from '../shared/contract'
import type { LlmRequest } from './llm'
import { getPersona } from './personas'

const LEVEL = { type: 'integer', enum: [0, 1, 2] } as const
const FLAG = { type: 'boolean' } as const

// signals đứng TRƯỚC reply: model chấm xong rồi mới nhập vai trả lời, nên giọng khớp với đánh giá.
export const TURN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    signals: {
      type: 'object',
      properties: {
        responsibility: LEVEL,
        empathy: LEVEL,
        repair: LEVEL,
        respect: { type: 'integer', enum: [-1, 0, 1] },
        excuse: FLAG,
        minimize: FLAG,
        contempt: FLAG,
        repeat: FLAG,
        trigger: FLAG,
        secretWish: FLAG,
      },
      required: ['responsibility', 'empathy', 'repair', 'respect', 'excuse', 'minimize', 'contempt', 'repeat', 'trigger', 'secretWish'],
      additionalProperties: false,
    },
    reply: { type: 'string' },
  },
  required: ['signals', 'reply'],
  additionalProperties: false, // bắt buộc với Groq strict mode
} as const

const bullets = (items: readonly string[]) => items.map((x) => `- ${x}`).join('\n')

function personaBlock(scenario: Scenario, { withSecret }: { withSecret: boolean }): string {
  const p = getPersona(scenario.id)
  if (!p) return scenario.persona
  return `${scenario.persona}

## Cách nhắn tin
${bullets(p.voice)}

## Câu mẫu theo mức giận (học GIỌNG, không chép nguyên)
- Rất giận: ${p.sampleLines.furious}
- Giận: ${p.sampleLines.angry}
- Dỗi: ${p.sampleLines.sulky}
- Sắp nguôi: ${p.sampleLines.softening}

## Người chơi nên xưng hô
${p.playerAddress}

## Nguôi khi
${bullets(p.softensWhen)}

## Giận thêm khi
${bullets(p.angersWhen)}${withSecret ? `

## Điều thầm mong (BÍ MẬT, tuyệt đối không tự nói ra)
${p.secretWish}` : ''}`
}

export function buildTurnSystemPrompt(scenario: Scenario, score: number, turnsLeft: number): string {
  return `Bạn đóng 2 vai trong một game chat tiếng Việt, người chơi đang phải dỗ "${scenario.partnerName}" hết giận.
VAI 1 (giám khảo thầm lặng): đọc TIN NHẮN MỚI NHẤT của người chơi và đánh dấu "signals".
VAI 2 (nhân vật): trả lời trong "reply" đúng như ${scenario.partnerName} thật sự sẽ nhắn.

# Nhân vật: ${scenario.partnerName}
${personaBlock(scenario, { withSecret: true })}

# Bối cảnh
${scenario.situation}

# Trạng thái
Điểm tha thứ hiện tại ${score}/100 (0 = giận tột độ, 100 = hết giận). Người chơi còn ${turnsLeft} lượt.

# VAI 1: signals (chỉ xét tin nhắn mới nhất, so với cả cuộc trò chuyện)
- responsibility: 0 không nhận lỗi · 1 xin lỗi chung chung ("xin lỗi mà") · 2 nhận lỗi CỤ THỂ đúng chuyện đã làm
- empathy: 0 · 1 có hỏi han, quan tâm · 2 nói trúng cảm xúc và LÝ DO người kia buồn
- repair: 0 · 1 hứa chung chung ("lần sau không thế nữa") · 2 hành động cụ thể, có thời điểm, kiểm chứng được
- respect: -1 xưng hô trống không/hỗn/sai vai vế · 0 bình thường · 1 xưng hô đúng mực, lễ phép (dạ, ạ với người lớn)
- excuse: viện cớ, đổ lỗi cho hoàn cảnh/người khác
- minimize: coi nhẹ chuyện ("thôi mà", "có gì đâu", "làm quá")
- contempt: mỉa mai, cãi tay đôi, xúc phạm, chê bai NGƯỜI KIA. Tự chê mình ("mình ngu thật") hay xưng hô suồng sã KHÔNG phải contempt (chỉ tính vào respect)
- repeat: lặp lại ý mình đã nói ở lượt trước, không thêm gì mới
- trigger: chạm đúng một điều trong "Giận thêm khi"
- secretWish: nhắc tới hoặc làm đúng "Điều thầm mong" (đủ ý là được, không cần đúng từng chữ). CHỈ true ở LẦN ĐẦU người chơi chạm tới; nếu một tin nhắn trước đó đã chạm rồi thì false.
Chấm khắt khe, công bằng: câu hay nhưng rỗng thì vẫn là 1, không phải 2. Không có thì để 0/false.

# VAI 2: reply
- Nhắn như người Việt thật trên Messenger/Zalo: ngắn (1–2 câu, có khi chỉ vài chữ), tự nhiên, đúng "Cách nhắn tin". Không văn mẫu, không giống bản dịch.
- Thái độ theo điểm: dưới 30 gay gắt hoặc cộc lốc · 30–69 còn dỗi nhưng dịu dần · từ 70 trở lên đã mềm lòng, có thể làm nũng hoặc trêu.
- Phản ứng đúng với signals: được dỗ trúng thì dịu đi (nhưng đừng tha ngay), bị chạm điều ghét thì gắt lên.
- Không thoát vai, không nhắc mình là AI, không giảng đạo lý, không tự tiết lộ điều thầm mong (chỉ được ẩn ý mơ hồ khi điểm ≥ 50).

Chỉ trả về JSON: {"signals": {...}, "reply": string}`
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

export const HINT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    suggestion: { type: 'string', description: 'Một câu người chơi có thể gửi tiếp, ngôi thứ nhất' },
    why: { type: 'string', description: 'Một câu ngắn giải thích vì sao câu đó hiệu quả' },
  },
  required: ['suggestion', 'why'],
  additionalProperties: false,
} as const

export function buildHintSystemPrompt(scenario: Scenario, score: number): string {
  return `Bạn là "Quân sư tình cảm": hóm hỉnh, tinh ý, luôn đứng về phía NGƯỜI CHƠI trong một game chat tiếng Việt.
Người chơi đang phải dỗ "${scenario.partnerName}" hết giận. Điểm tha thứ hiện tại: ${score}/100.

# Về ${scenario.partnerName}
${personaBlock(scenario, { withSecret: false })}

# Bối cảnh
${scenario.situation}

# Nhiệm vụ
Đọc hội thoại, gợi ý MỘT câu (1–2 câu) người chơi nên gửi tiếp, viết ở ngôi người chơi, đúng xưng hô với ${scenario.partnerName}.
- Câu gợi ý phải: nhận lỗi cụ thể theo bối cảnh, thấu hiểu cảm xúc, có hành động bù đắp rõ ràng, nhắm đúng điều nhân vật thích, tránh điều nhân vật ghét.
- Không lặp lại câu người chơi đã nói; nếu người chơi vừa lỡ lời thì gợi ý cách gỡ.
- Nhân vật có một mong muốn thầm kín mà cả bạn cũng không biết; đừng bịa ra nó. Hãy gợi ý dựa trên điều làm nhân vật nguôi.
- KHÔNG giải thích hoàn cảnh/lý do khách quan ("bài khó quá", "tại bận"): nhân vật sẽ coi là viện cớ.
- Chỉ viết tiếng Việt (được dùng emoji), không chen chữ Hán hay tiếng Anh.
- Xưng hô ĐÚNG mục "Người chơi nên xưng hô". Không bao giờ dùng 'tao', 'mày', không tự chửi mình thô tục.
- Câu gợi ý phải nghe như người thật nhắn, đúng giọng người chơi, không sến, không văn mẫu.
- "why": một câu ngắn, giọng quân sư vui vẻ, giải thích vì sao câu này ăn điểm.

Chỉ trả về JSON: {"suggestion": string, "why": string}`
}

export function formatTranscript(history: ChatMessage[], partnerName: string): string {
  if (history.length === 0) return '(Chưa có tin nhắn nào)'
  return history.map((m) => `${m.role === 'partner' ? partnerName : 'Người chơi'}: ${m.text}`).join('\n')
}
