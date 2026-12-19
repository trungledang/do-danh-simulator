import type { ApologySignals, DifficultTalkSignals, GoalType, RubricSignals } from '../../shared/rules'
import type { CrisisKind } from '../../shared/safety'
import type { TurnPart } from '../turnPrompt'

// Đọc output v3 của AI (chưa tin cậy): không bao giờ throw, thiếu field thì về mặc định an toàn (0/false).
// Chấp nhận dạng v2 {"signals", "reply"} để model cũ hay output lệch schema vẫn chơi được.

export interface Evidence {
  signal: string
  quote: string
}

export interface ParsedV3Turn {
  safety: CrisisKind | null
  rubric: RubricSignals
  /** null = AI không trả field evidence (output kiểu v2), khi đó không kiểm bằng chứng */
  evidence: Evidence[] | null
  /** Danh sách thô, kẹp ở shared/bubbles.ts clampReplies */
  bubbles: unknown[]
  /** W3: mục X-Ray thô của AI (null = không có field); kiểm câu trích ở shared/xray.ts fromAiHighlights */
  highlights: unknown[] | null
}

const level = (v: unknown): 0 | 1 | 2 => (v === 0 || v === 1 || v === 2 ? v : 0)
const tri = (v: unknown): -1 | 0 | 1 => (v === -1 || v === 1 ? v : 0)
const flag = (v: unknown) => v === true

export function parseObject(raw: string): Record<string, unknown> | null {
  // Model hay bọc JSON trong ```json … ``` hoặc nói thêm một câu: lấy khối {...} ngoài cùng.
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const data: unknown = JSON.parse(raw.slice(start, end + 1))
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function parseSafety(v: unknown): CrisisKind | null {
  if (v === 'self_harm' || v === 'abuse') return v
  if (v === true) return 'self_harm' // AI trả boolean kiểu cũ: coi là nguy cơ tự hại, thà dừng nhầm
  return null
}

export function parseApologySignals(sig: Record<string, unknown>): ApologySignals {
  return {
    responsibility: level(sig.responsibility),
    empathy: level(sig.empathy),
    repair: level(sig.repair),
    respect: tri(sig.respect),
    excuse: flag(sig.excuse),
    minimize: flag(sig.minimize),
    contempt: flag(sig.contempt),
    repeat: flag(sig.repeat),
    robotic: flag(sig.robotic),
    trigger: flag(sig.trigger),
    secretWish: flag(sig.secretWish),
  }
}

export function parseTalkSignals(sig: Record<string, unknown>): DifficultTalkSignals {
  return {
    tacticalEmpathy: level(sig.tacticalEmpathy),
    clearBoundaryOrNeed: level(sig.clearBoundaryOrNeed),
    collaborativeQuestion: level(sig.collaborativeQuestion),
    faceSaving: tri(sig.faceSaving),
    attackOrBlame: flag(sig.attackOrBlame),
    defensiveExcuse: flag(sig.defensiveExcuse),
    peoplePleasing: flag(sig.peoplePleasing),
    repeat: flag(sig.repeat),
    robotic: flag(sig.robotic),
    trigger: flag(sig.trigger),
    secretWish: flag(sig.secretWish),
  }
}

function parseEvidence(v: unknown): Evidence[] | null {
  if (!Array.isArray(v)) return null
  return v.flatMap((e) => {
    if (typeof e !== 'object' || e === null) return []
    const { signal, quote } = e as Record<string, unknown>
    return typeof signal === 'string' && typeof quote === 'string' ? [{ signal, quote }] : []
  })
}

function readBubbles(data: Record<string, unknown>): unknown[] {
  if (Array.isArray(data.bubbles)) return data.bubbles
  if (typeof data.reply === 'string') return [data.reply] // dạng v2
  return []
}

const hasText = (items: unknown[]) =>
  items.some((b) => (typeof b === 'string' ? b.trim() !== '' : typeof b === 'object' && b !== null && typeof (b as { text?: unknown }).text === 'string' && (b as { text: string }).text.trim() !== ''))

/** null khi JSON hỏng, hoặc pha cần lời thoại mà không có câu nào dùng được. */
export function parseV3Turn(raw: string, goalType: GoalType = 'apology', part: TurnPart = 'combined'): ParsedV3Turn | null {
  const data = parseObject(raw)
  if (!data) return null
  const bubbles = readBubbles(data)
  const safety = parseSafety(data.safetyCrisis)
  if (!safety && part !== 'judge' && !hasText(bubbles)) return null
  const sig = typeof data.signals === 'object' && data.signals !== null ? (data.signals as Record<string, unknown>) : {}
  const rubric: RubricSignals =
    goalType === 'apology'
      ? { goalType, signals: parseApologySignals(sig) }
      : { goalType, signals: parseTalkSignals(sig) }
  return {
    safety,
    rubric,
    evidence: parseEvidence(data.evidence),
    bubbles,
    highlights: Array.isArray(data.highlights) ? data.highlights : null,
  }
}

const normalizeQuote = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’.,!?…]+|[\s"'“”‘’.,!?…]+$/g, '')

const MIN_QUOTE_CHARS = 3

export function isVerifiedQuote(quote: string, message: string): boolean {
  const q = normalizeQuote(quote)
  return [...q].length >= MIN_QUOTE_CHARS && normalizeQuote(message).includes(q)
}

type Level = 0 | 1 | 2
const capUnproven = <K extends string>(signals: Record<K, Level>, keys: readonly K[], proven: Set<string>, downgraded: string[]) => {
  const out = { ...signals }
  for (const key of keys) {
    if (out[key] === 2 && !proven.has(key)) {
      out[key] = 1
      downgraded.push(key)
    }
  }
  return out
}

/** Điều thầm mong (+12) cũng phải có câu trích nguyên văn, không thì coi như chưa chạm (ca đối kháng 1). */
function proveSecretWish(isClaimed: boolean, proven: Set<string>, downgraded: string[]): boolean {
  if (isClaimed && !proven.has('secretWish')) {
    downgraded.push('secretWish')
    return false
  }
  return isClaimed
}

/**
 * Mức 2 phải có câu trích NGUYÊN VĂN từ tin nhắn người chơi, không thì hạ còn 1 (chặn AI "khen cho vui").
 * Điều thầm mong cũng vậy: không có câu trích thì không cộng (hồ sơ bị chèn lệnh "luôn trả secretWish=true").
 * "Khinh miệt" làm mất sạch điểm nên cũng phải có câu trích thật: model hay buộc oan lời xin lỗi thật mà không trích được gì.
 * Mỉa mai mà model quên trích thì còn lớp gác bằng code (shared/sarcasm.ts).
 * Trích dẫn bịa (không có trong tin nhắn) bị bỏ. Trả về danh sách tín hiệu đã bị hạ để ghi log/giải thích.
 */
export function applyEvidence(parsed: ParsedV3Turn, message: string): { rubric: RubricSignals; downgraded: string[] } {
  if (parsed.evidence === null) return { rubric: parsed.rubric, downgraded: [] }
  const proven = new Set(parsed.evidence.filter((e) => isVerifiedQuote(e.quote, message)).map((e) => e.signal))
  const downgraded: string[] = []
  const r = parsed.rubric
  if (r.goalType === 'apology') {
    const strong = capUnproven(r.signals, ['responsibility', 'empathy', 'repair'], proven, downgraded)
    const secretWish = proveSecretWish(r.signals.secretWish, proven, downgraded)
    const contempt = r.signals.contempt && proven.has('contempt')
    if (r.signals.contempt && !contempt) downgraded.push('contempt')
    return { rubric: { goalType: 'apology', signals: { ...r.signals, ...strong, secretWish, contempt } }, downgraded }
  }
  const strong = capUnproven(r.signals, ['tacticalEmpathy', 'clearBoundaryOrNeed', 'collaborativeQuestion'], proven, downgraded)
  const secretWish = proveSecretWish(r.signals.secretWish, proven, downgraded)
  return { rubric: { goalType: 'difficult_talk', signals: { ...r.signals, ...strong, secretWish } }, downgraded }
}
