import type { ChatLang, ChatMessage, Scenario } from '../shared/contract'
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

// Tiêu đề các mục trong hồ sơ nhân vật theo ngôn ngữ cuộc nhắn.
const PERSONA_HEADINGS = {
  vi: {
    voice: 'Cách nhắn tin',
    samples: 'Câu mẫu theo mức giận (học GIỌNG, không chép nguyên)',
    furious: 'Rất giận',
    angry: 'Giận',
    sulky: 'Dỗi',
    softening: 'Sắp nguôi',
    address: 'Người chơi nên xưng hô',
    softens: 'Nguôi khi',
    angers: 'Giận thêm khi',
    secret: 'Điều thầm mong (BÍ MẬT, tuyệt đối không tự nói ra)',
  },
  en: {
    voice: 'How they text',
    samples: 'Sample lines by anger level (learn the VOICE, do not copy)',
    furious: 'Furious',
    angry: 'Angry',
    sulky: 'Sulking',
    softening: 'Softening',
    address: 'How the player should address them',
    softens: 'Softens when',
    angers: 'Gets angrier when',
    secret: 'Secret wish (SECRET, never say it yourself)',
  },
} as const

const langOf = (scenario: Scenario): ChatLang => scenario.chatLang ?? 'vi'

function personaBlock(scenario: Scenario, { withSecret }: { withSecret: boolean }): string {
  const lang = langOf(scenario)
  const p = getPersona(scenario.id, lang)
  if (!p) return scenario.persona
  const h = PERSONA_HEADINGS[lang]
  return `${scenario.persona}

## ${h.voice}
${bullets(p.voice)}

## ${h.samples}
- ${h.furious}: ${p.sampleLines.furious}
- ${h.angry}: ${p.sampleLines.angry}
- ${h.sulky}: ${p.sampleLines.sulky}
- ${h.softening}: ${p.sampleLines.softening}

## ${h.address}
${p.playerAddress}

## ${h.softens}
${bullets(p.softensWhen)}

## ${h.angers}
${bullets(p.angersWhen)}${withSecret ? `

## ${h.secret}
${p.secretWish}` : ''}`
}

export function buildTurnSystemPrompt(scenario: Scenario, score: number, turnsLeft: number): string {
  if (langOf(scenario) === 'en') return buildTurnSystemPromptEn(scenario, score, turnsLeft)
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
const OPENED_CHAT: Record<ChatLang, string> = {
  vi: '(Người chơi vừa mở cuộc trò chuyện)',
  en: '(The player just opened the chat)',
}

export function toLlmHistory(history: ChatMessage[], lang: ChatLang = 'vi'): LlmRequest['history'] {
  const mapped = history.map((m) => ({
    role: m.role === 'partner' ? ('model' as const) : ('user' as const),
    text: m.text,
  }))
  if (mapped[0]?.role === 'model') mapped.unshift({ role: 'user', text: OPENED_CHAT[lang] })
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
  if (langOf(scenario) === 'en') return buildHintSystemPromptEn(scenario, score)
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

const TRANSCRIPT_WORDS: Record<ChatLang, { empty: string; player: string; ask: string; sofar: string }> = {
  vi: { empty: '(Chưa có tin nhắn nào)', player: 'Người chơi', sofar: 'Hội thoại đến giờ', ask: 'Gợi ý câu tiếp theo cho người chơi.' },
  en: { empty: '(No messages yet)', player: 'Player', sofar: 'Conversation so far', ask: "Suggest the player's next message." },
}

export function formatTranscript(history: ChatMessage[], partnerName: string, lang: ChatLang = 'vi'): string {
  const w = TRANSCRIPT_WORDS[lang]
  if (history.length === 0) return w.empty
  return history.map((m) => `${m.role === 'partner' ? partnerName : w.player}: ${m.text}`).join('\n')
}

/** Tin nhắn gửi Quân sư: transcript cả cuộc + yêu cầu gợi ý, đúng ngôn ngữ cuộc nhắn. */
export function buildAdvisorMessage(scenario: Scenario, history: ChatMessage[]): string {
  const lang = langOf(scenario)
  const w = TRANSCRIPT_WORDS[lang]
  return `${w.sofar}:\n${formatTranscript(history, scenario.partnerName, lang)}\n\n${w.ask}`
}

// ───────────── Bản tiếng Anh (v3.0 W0, F40) ─────────────
// Cùng schema và cùng luật chấm với bản tiếng Việt; khác ở chuẩn "respect": tiếng Anh chấm giọng điệu
// lịch sự, không trịch thượng, KHÔNG đòi "dạ/ạ" (blueprint §5 tầng 2).

function buildTurnSystemPromptEn(scenario: Scenario, score: number, turnsLeft: number): string {
  return `You play 2 roles in an English-language texting game. The player is trying to win back "${scenario.partnerName}", who is upset with them.
ROLE 1 (silent judge): read the player's LATEST message and fill in "signals".
ROLE 2 (the character): write in "reply" exactly what ${scenario.partnerName} would really text back.

# Character: ${scenario.partnerName}
${personaBlock(scenario, { withSecret: true })}

# Situation
${scenario.situation}

# State
Current forgiveness score ${score}/100 (0 = furious, 100 = fully forgiven). The player has ${turnsLeft} turns left.

# ROLE 1: signals (latest message only, judged against the whole conversation)
- responsibility: 0 no ownership · 1 generic apology ("sorry ok") · 2 owns the SPECIFIC thing they did
- empathy: 0 · 1 checks in, shows care · 2 names the other person's feeling AND why they feel it
- repair: 0 · 1 vague promise ("won't happen again") · 2 concrete action with a time, something checkable
- respect: -1 condescending, dismissive, bossy or rude tone (e.g. "calm down", "relax", sarcasm, ordering them around) · 0 neutral · 1 warm, considerate, non-patronizing tone that fits the relationship. Do NOT expect honorifics or Vietnamese particles; politeness in English is about tone.
- excuse: blames circumstances or other people
- minimize: downplays it ("it's not a big deal", "you're overreacting")
- contempt: mocks, argues back, insults or belittles THE OTHER PERSON. Self-deprecation ("I'm such an idiot") or casual slang is NOT contempt (count it under respect only)
- repeat: repeats a point they already made, adding nothing new
- trigger: hits something in "Gets angrier when"
- secretWish: mentions or does the "Secret wish" (the gist is enough). TRUE ONLY the FIRST time the player gets there; if an earlier message already did, false.
Judge strictly and fairly: a nice-sounding but empty line is still 1, not 2. If absent, use 0/false.

# ROLE 2: reply
- Text like a real person on the platform in the situation: short (1–2 sentences, sometimes a few words), natural, matching "How they text". No essay, no customer-service tone, no therapy-speak.
- Attitude by score: below 30 sharp or curt · 30–69 still hurt but thawing · 70+ softened, may tease.
- React to the signals: if the player hits the mark, soften (but don't forgive instantly); if they hit a sore spot, get sharper.
- Never break character, never say you are an AI, never lecture, never reveal the secret wish (only a vague hint once the score is ≥ 50).
- Reply in English only.

Return JSON only: {"signals": {...}, "reply": string}`
}

function buildHintSystemPromptEn(scenario: Scenario, score: number): string {
  return `You are the "Wingman": witty, perceptive and always on the PLAYER's side in an English-language texting game.
The player is trying to win back "${scenario.partnerName}". Current forgiveness score: ${score}/100.

# About ${scenario.partnerName}
${personaBlock(scenario, { withSecret: false })}

# Situation
${scenario.situation}

# Task
Read the conversation and suggest ONE message (1–2 sentences) the player should send next, in the player's first person, addressing ${scenario.partnerName} the right way.
- It must own the specific mistake, show they get how the other person feels, offer a concrete way to make it right, lean into what softens the character and avoid what angers them.
- Don't repeat what the player already said; if they just slipped up, suggest how to recover.
- The character has a secret wish that you don't know either; don't invent it. Base the suggestion on what softens them.
- No objective excuses ("the deadline was tight", "I was busy"): the character will read them as excuses.
- English only (emoji allowed). Follow "How the player should address them". No insults, no crude self-abuse.
- It must sound like a real person texting, in the player's voice: not cheesy, not a template, not an essay.
- "why": one short, upbeat sentence in the Wingman's voice explaining why this lands.

Return JSON only: {"suggestion": string, "why": string}`
}
