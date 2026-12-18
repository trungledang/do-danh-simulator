// Luật game: hàm thuần, nguồn sự thật duy nhất (PRD §5). UI và server chỉ gọi lại.
import { GAME, type Difficulty, type Emotion, type GameStatus, type HintResponse } from './contract'
import { REASON_CODE_TONE, type ReasonCode } from './reasonCodes'

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function clampDelta(delta: number): number {
  if (Number.isNaN(delta)) return 0
  return clamp(Math.round(delta), -GAME.MAX_DELTA, GAME.MAX_DELTA)
}

export function applyTurn(score: number, delta: number): number {
  return clamp(score + clampDelta(delta), GAME.LOSE_SCORE, GAME.WIN_SCORE)
}

export function getStatus(score: number, turnsUsed: number): GameStatus {
  if (score >= GAME.WIN_SCORE) return 'won'
  if (score <= GAME.LOSE_SCORE || turnsUsed >= GAME.MAX_TURNS) return 'lost'
  return 'playing'
}

// Output của LLM là dữ liệu chưa tin cậy: không bao giờ throw, hỏng thì trả null.
function parseJsonObject(raw: string): Record<string, unknown> | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    const data: unknown = JSON.parse(text)
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// Output Quân sư: hỏng hoặc thiếu suggestion -> null.
export function parseHint(raw: string): HintResponse | null {
  const data = parseJsonObject(raw)
  if (!data) return null
  const { suggestion, why } = data
  if (typeof suggestion !== 'string' || suggestion.trim() === '') return null
  return { suggestion: suggestion.trim(), why: typeof why === 'string' ? why.trim() : '' }
}

// ───────────────── Chấm điểm theo tâm lý học ─────────────────
// LLM chỉ NHẬN DIỆN tín hiệu (việc nó giỏi); code TÍNH điểm (tất định, test được, giải thích được).
// Cơ sở:
// - Lewicki, Polin & Lount (2016), "An Exploration of the Structure of Effective Apologies":
//   trong 6 thành phần lời xin lỗi, NHẬN TRÁCH NHIỆM và ĐỀ NGHỊ BÙ ĐẮP có tác động lớn nhất.
// - Gottman: "Four Horsemen" (chỉ trích, KHINH MIỆT, PHÒNG THỦ/viện cớ, lảng tránh) phá vỡ hoà giải;
//   khi đang "ngập" cảm xúc (flooding), lời dỗ ngấm kém hơn → hệ số tiếp nhận theo điểm.
// - Văn hoá Việt: xưng hô và lễ phép (giữ thể diện cho người lớn/người đang giận) có trọng số riêng.

export interface Signals {
  responsibility: 0 | 1 | 2 // 0 không nhận lỗi · 1 xin lỗi chung chung · 2 nhận lỗi cụ thể đúng chuyện
  empathy: 0 | 1 | 2 // 0 · 1 có quan tâm · 2 gọi đúng cảm xúc/lý do người kia buồn
  repair: 0 | 1 | 2 // 0 · 1 hứa chung chung · 2 hành động cụ thể, có thời điểm/kiểm chứng được
  respect: -1 | 0 | 1 // -1 trống không/hỗn · 0 bình thường · 1 xưng hô đúng mực, lễ phép
  excuse: boolean // viện cớ, đổ lỗi hoàn cảnh/người khác
  minimize: boolean // coi nhẹ: "thôi mà", "có gì đâu", "làm quá"
  contempt: boolean // mỉa mai, cãi tay đôi, xúc phạm
  repeat: boolean // lặp lại ý đã nói
  trigger: boolean // chạm đúng điều nhân vật ghét (angersWhen)
  secretWish: boolean // chạm đúng điều nhân vật thầm mong
}

export const NO_SIGNALS: Signals = {
  responsibility: 0,
  empathy: 0,
  repair: 0,
  respect: 0,
  excuse: false,
  minimize: false,
  contempt: false,
  repeat: false,
  trigger: false,
  secretWish: false,
}

const W = {
  responsibility: [0, 3, 8],
  empathy: [0, 2, 6],
  repair: [0, 3, 8],
  respectBonus: 2,
  disrespect: -6,
  secretWish: 12,
  excuse: -8,
  minimize: -10,
  contempt: -15,
  repeat: -5,
  trigger: -8,
} as const

// Độ khó theo nhân vật: điểm khởi đầu, hệ số cộng (gain) và hệ số trừ (pain).
export const DIFFICULTY: Record<Difficulty, { label: string; startScore: number; gain: number; pain: number }> = {
  easy: { label: 'Dễ', startScore: 40, gain: 1.1, pain: 0.8 },
  medium: { label: 'Vừa', startScore: GAME.START_SCORE, gain: 1, pain: 1 },
  hard: { label: 'Khó', startScore: 25, gain: 0.85, pain: 1.3 },
}

export const startScoreFor = (d: Difficulty | undefined) => DIFFICULTY[d ?? 'medium'].startScore

// Câu quá đáng (khinh miệt + coi nhẹ/hỗn/chạm điều ghét) = bị block ngay, như ngoài đời.
// #30: câu có nhận lỗi hoặc bù đắp thật thì không bao giờ block ngay (chỉ trừ điểm), để người chơi
// làm theo Quân sư hay xin lỗi vụng về không bị thua oan ở lượt 1.
export const isInstantBlock = (sig: Signals) =>
  sig.contempt &&
  (sig.minimize || sig.respect === -1 || sig.trigger) &&
  sig.responsibility === 0 &&
  sig.repair === 0

// Đang càng giận, lời dỗ càng khó lọt tai.
const receptivity = (score: number) => (score < 30 ? 0.6 : score < 70 ? 0.8 : 1)

export function computeDelta(sig: Signals, score: number, difficulty: Difficulty = 'medium'): number {
  const { gain, pain } = DIFFICULTY[difficulty]
  const positive =
    W.responsibility[sig.responsibility] + W.empathy[sig.empathy] + W.repair[sig.repair] + (sig.respect === 1 ? W.respectBonus : 0)
  const negative =
    (sig.respect === -1 ? W.disrespect : 0) +
    (sig.excuse ? W.excuse : 0) +
    (sig.minimize ? W.minimize : 0) +
    (sig.contempt ? W.contempt : 0) +
    (sig.repeat ? W.repeat : 0) +
    (sig.trigger ? W.trigger : 0)
  const bonus = sig.secretWish ? W.secretWish : 0
  return clampDelta(positive * receptivity(score) * gain + bonus + negative * pain)
}

export function emotionFromScore(score: number): Emotion {
  if (score < 20) return 'furious'
  if (score < 45) return 'angry'
  if (score < 70) return 'sulky'
  if (score < 95) return 'softening'
  return 'happy'
}

// Thứ tự cố định: chạm điều thầm mong, các mục ✓, các mục ~, rồi các mục ✗ (giữ đúng thứ tự chip của v2).
const LEVEL_CODE = {
  responsibility: [null, 'RESPONSIBILITY_PARTIAL', 'RESPONSIBILITY_HIGH'],
  empathy: [null, 'EMPATHY_PARTIAL', 'EMPATHY_HIGH'],
  repair: [null, 'REPAIR_PARTIAL', 'REPAIR_HIGH'],
} as const

/** v3.0 W0: lý do dạng mã bất biến. FE đổi ra chữ theo ngôn ngữ (src/i18n). Mảng trả về đã đóng băng. */
export function buildReasonCodes(sig: Signals, opts: { isBlocked?: boolean } = {}): readonly ReasonCode[] {
  const good: ReasonCode[] = []
  const neutral: ReasonCode[] = []
  if (sig.secretWish) good.push('SECRET_WISH_HIT')
  for (const key of ['responsibility', 'empathy', 'repair'] as const) {
    const code = LEVEL_CODE[key][sig[key]]
    if (code) (REASON_CODE_TONE[code] === 'neutral' ? neutral : good).push(code)
  }
  if (sig.respect === 1) good.push('RESPECT_HIGH')
  const bad: ReasonCode[] = []
  if (sig.respect === -1) bad.push('DISRESPECT')
  if (sig.excuse) bad.push('EXCUSE')
  if (sig.minimize) bad.push('MINIMIZE')
  if (sig.contempt) bad.push('CONTEMPT')
  if (sig.repeat) bad.push('REPEAT')
  if (sig.trigger) bad.push('TRIGGER')
  if (opts.isBlocked) bad.push('INSTANT_BLOCK')
  return Object.freeze([...good, ...neutral, ...bad])
}

// Chữ tiếng Việt cho `reasons` (chuỗi) mà FE v2 đang hiện. Giữ để không phá API cũ; FE v3 dùng reasonCodes + src/i18n.
// src/i18n/vi.ts phải trùng với bảng này cho các mã đã phát hành (có test chặn lệch).
export const LEGACY_REASON_TEXT_VI: Readonly<Partial<Record<ReasonCode, string>>> = Object.freeze({
  SECRET_WISH_HIT: '💡 Chạm đúng điều người ta thầm mong!',
  RESPONSIBILITY_HIGH: '✓ Nhận lỗi cụ thể',
  RESPONSIBILITY_PARTIAL: '~ Xin lỗi còn chung chung',
  EMPATHY_HIGH: '✓ Thấu hiểu cảm xúc',
  EMPATHY_PARTIAL: '~ Có quan tâm cảm xúc',
  REPAIR_HIGH: '✓ Bù đắp cụ thể',
  REPAIR_PARTIAL: '~ Hứa hẹn chung chung',
  RESPECT_HIGH: '✓ Xưng hô lễ phép',
  DISRESPECT: '✗ Xưng hô thiếu tôn trọng',
  EXCUSE: '✗ Viện cớ, đổ lỗi',
  MINIMIZE: '✗ Coi nhẹ chuyện',
  CONTEMPT: '✗ Mỉa mai, cãi lại',
  REPEAT: '✗ Lặp lại ý cũ',
  TRIGGER: '✗ Chạm đúng điều người ta ghét',
  INSTANT_BLOCK: '✗ Quá đáng: bị block ngay 🚫',
  // v3.0 W1: ván lưu cũng giữ chữ cho hai mã mới có thể xuất hiện ở chế độ cổ điển.
  ROBOTIC_TONE: '✗ Nghe như văn mẫu, không giống người nhắn',
  PREMATURE_REPAIR: '✗ Vội bù đắp khi người ta còn đang giận',
})

export function reasonCodesToLegacyText(codes: readonly ReasonCode[]): string[] {
  return codes.flatMap((c) => {
    const text = LEGACY_REASON_TEXT_VI[c]
    return text ? [text] : []
  })
}

// Lý do hiển thị cho người chơi: ✓ cộng, ~ trung tính, ✗ trừ.
export function buildReasons(sig: Signals): string[] {
  return reasonCodesToLegacyText(buildReasonCodes(sig))
}

const level = (v: unknown) => (v === 0 || v === 1 || v === 2 ? v : 0)
const flag = (v: unknown) => v === true

export interface JudgeTurn {
  reply: string
  signals: Signals
}

// #25: AI có lúc lan man 1000+ ký tự dù prompt bảo ≤ 2 câu. Reply phải lọt giới hạn history của server
// (validate.ts MAX_HISTORY_TEXT = 1000), không thì lượt sau bị 400 và ván bị kẹt. Cắt ở ranh giới câu cho tự nhiên.
export const MAX_REPLY_LENGTH = 400

export function clampReply(text: string, max: number = MAX_REPLY_LENGTH): string {
  const t = text.trim()
  if (t.length <= max) return t
  const head = t.slice(0, max)
  let cut = -1
  for (const m of head.matchAll(/[.!?…](?=\s|$)|\n/g)) {
    const end = m[0] === '\n' ? m.index : m.index + 1
    if (end >= max * 0.3) cut = end
  }
  if (cut > 0) return head.slice(0, cut).trimEnd()
  const room = t.slice(0, max - 1)
  const space = room.lastIndexOf(' ')
  return (space > 0 ? room.slice(0, space) : room).trimEnd() + '…'
}

// Output LLM: { signals: {...}, reply }. Sai kiểu → mặc định an toàn (0/false), không throw.
export function parseJudgeTurn(raw: string): JudgeTurn | null {
  const data = parseJsonObject(raw)
  if (!data) return null
  const { reply } = data
  if (typeof reply !== 'string' || reply.trim() === '') return null
  const sig = (typeof data.signals === 'object' && data.signals !== null ? data.signals : {}) as Record<string, unknown>
  return {
    reply: clampReply(reply),
    signals: {
      responsibility: level(sig.responsibility),
      empathy: level(sig.empathy),
      repair: level(sig.repair),
      respect: sig.respect === -1 || sig.respect === 1 ? sig.respect : 0,
      excuse: flag(sig.excuse),
      minimize: flag(sig.minimize),
      contempt: flag(sig.contempt),
      repeat: flag(sig.repeat),
      trigger: flag(sig.trigger),
      secretWish: flag(sig.secretWish),
    },
  }
}
