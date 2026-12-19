// Tín hiệu "robotic": tin nhắn nghe như văn mẫu (kiểu ChatGPT) thay vì người thật đang nhắn tin.
// Hàm thuần, tất định: code tự đo, để ý kiến của LLM chấm điểm không phải nguồn duy nhất.
// KHÔNG BAO GIỜ gắn nhãn "do AI viết": máy dò GPT gắn nhầm 61% bài TOEFL của người viết không phải
// bản ngữ (Liang et al., Patterns 2023). Ở đây chỉ hỏi: câu này có giống người đang nhắn tin không?
// Nguồn: research-global.md §4 (Kobak et al. 2024 "excess vocabulary"; bảng đặc trưng tất định),
// research-china.md (luật chống lặp: giống tin trước >= 0.9 thì tính là lặp).
import type { ChatLang } from './contract'

export type Channel = 'chat' | 'email'

export type RoboticFeatureId =
  | 'length_vs_channel'
  | 'markup'
  | 'formal_connectors'
  | 'empathy_template'
  | 'list_structure'
  | 'no_particles'
  | 'over_polished'

/** spans: các chuỗi con đúng nguyên văn đã kích hoạt đặc trưng. Rỗng = cả tin nhắn (độ dài, thiếu tiểu từ). */
export interface RoboticFeature {
  id: RoboticFeatureId
  weight: number
  spans: string[]
}

export interface RoboticReport {
  score: number // 0..1, làm tròn 2 chữ số
  isRobotic: boolean // score >= ROBOTIC_THRESHOLD
  features: RoboticFeature[]
}

/** Từ ngưỡng này trở lên thì coi là văn mẫu. Một đặc trưng đơn lẻ không bao giờ đủ chạm ngưỡng. */
export const ROBOTIC_THRESHOLD = 0.5

/** Luật chống lặp (research-china.md): giống một tin trước đó >= 0.9 là lặp. */
const REPEAT_THRESHOLD = 0.9

// ───────────────── Trọng số (mỗi dòng: lý do + nguồn) ─────────────────
const WEIGHTS = {
  // Chat: người thật nhắn ngắn (~120 ký tự); research-global §4 đề xuất phạt khi vượt ~2.5 lần.
  chatLong: { mild: 0.15, strong: 0.3, extreme: 0.4 },
  // Ngưỡng ký tự cho chat: >160 nhẹ, >280 mạnh, >600 rất mạnh (brief V3, chỉnh theo dữ liệu sau).
  chatLimits: { mild: 160, strong: 280, extreme: 600 },
  // Email được phép dài hơn nhiều (research-global §4: chuẩn email ≈ 600, phạt khi > 1500).
  emailLong: { mild: 0.15, strong: 0.3 },
  emailLimits: { mild: 1500, strong: 3000 },
  // Markdown (**, #, gạch đầu dòng, emoji đầu dòng) gần như không có trong tin Zalo/Messenger (research-global §4 structure_markup).
  markup: { one: 0.25, many: 0.45 },
  // Liệt kê có đánh số, "Thứ nhất, … Thứ hai, …", nhiều đoạn văn trong một tin chat (research-global §4 structure_markup).
  listStructure: 0.25,
  // Từ nối văn viết: 1 lần là yếu, từ 2 lần là mạnh (research-global §4 formal_connectors; Kobak et al. "additionally").
  formalConnectors: { one: 0.1, two: 0.25, many: 0.35 },
  // Câu đồng cảm khuôn mẫu: dấu hiệu văn mẫu rõ nhất (research-global §4 empathy_template).
  empathyTemplate: { one: 0.3, many: 0.45 },
  // Tin tiếng Việt dài mà không có tiểu từ khẩu ngữ nào (à, nhé, nha, ơi…) (research-global §4 no_particles).
  noParticles: 0.2,
  // Câu nào cũng dài, viết hoa chuẩn, chấm câu hoàn hảo: chỉ là tín hiệu yếu (heuristic của brief V3).
  overPolished: 0.15,
  // Email được phép trang trọng và có cấu trúc: các đặc trưng văn viết chỉ còn 30% trọng số.
  emailFactor: 0.3,
} as const

const NO_PARTICLES_MIN_CHARS = 120 // tin ngắn hơn không bao giờ bị xét thiếu tiểu từ
const OVER_POLISHED_MIN_CHARS = 160
const OVER_POLISHED_MIN_SENTENCES = 3
const OVER_POLISHED_MIN_AVG_SENTENCE_CHARS = 45

const round2 = (n: number) => Math.round(n * 100) / 100

// ───────────────── Bản chuẩn hoá có ánh xạ về văn bản gốc ─────────────────
// Để so khớp không phân biệt hoa thường (và dấu, nếu fold) mà vẫn trả về span đúng nguyên văn.
export interface TextView {
  text: string
  starts: number[] // starts[k]: vị trí trong văn bản gốc của ký tự (code unit) thứ k
  ends: number[]
}

const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu

export function buildView(raw: string, fold: boolean): TextView {
  let text = ''
  const starts: number[] = []
  const ends: number[] = []
  let pendingSpace = ''
  let spaceStart = 0
  let spaceEnd = 0
  const push = (chunk: string, s: number, e: number) => {
    for (let k = 0; k < chunk.length; k++) {
      text += chunk[k]
      starts.push(s)
      ends.push(e)
    }
  }
  for (const m of raw.matchAll(CLUSTER)) {
    const cluster = m[0]
    const s = m.index
    const e = s + cluster.length
    if (/^\s/u.test(cluster)) {
      // Gộp chuỗi khoảng trắng thành 1 ký tự; giữ '\n' vì nó đánh dấu đầu câu/dòng.
      if (!pendingSpace) spaceStart = s
      pendingSpace = pendingSpace === '\n' || cluster.includes('\n') ? '\n' : ' '
      spaceEnd = e
      continue
    }
    if (pendingSpace) {
      if (text) push(pendingSpace, spaceStart, spaceEnd)
      pendingSpace = ''
    }
    let n = cluster.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'")
    if (fold) n = n.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    push(n, s, e)
  }
  return { text, starts, ends }
}

export function sliceOriginal(raw: string, view: TextView, start: number, end: number): string {
  if (end <= start) return ''
  return raw.slice(view.starts[start], view.ends[end - 1])
}

/** Tìm mọi khớp của các mẫu trong view; trả span gốc (theo thứ tự xuất hiện) và số mẫu khác nhau đã khớp. */
function findMatches(raw: string, view: TextView, patterns: readonly RegExp[]): { spans: string[]; distinct: number } {
  const hits: { at: number; span: string }[] = []
  let distinct = 0
  for (const pattern of patterns) {
    let matched = false
    for (const m of view.text.matchAll(pattern)) {
      if (m[0].length === 0) continue
      matched = true
      hits.push({ at: m.index, span: sliceOriginal(raw, view, m.index, m.index + m[0].length) })
    }
    if (matched) distinct++
  }
  hits.sort((a, b) => a.at - b.at)
  return { spans: hits.map((h) => h.span), distinct }
}

// ───────────────── Danh sách từ ─────────────────
const WB_START = '(?<![\\p{L}\\p{N}])'
const WB_END = '(?![\\p{L}\\p{N}])'
// Từ nối chỉ tính khi đứng đầu câu/dòng hoặc sau dấu phẩy (đúng vai trò từ nối, tránh "thứ ba" = ngày).
const CONNECTOR_START = "(?<=(?:^|[.!?;:…,\\n(\\-–—*_\"“])\\s*)"

// So khớp trên view giữ dấu (tiếng Việt viết sẵn có dấu, tránh trùng khi bỏ dấu: "do đó" ≠ "do đỏ").
const VI_CONNECTORS = [
  'tuy nhiên',
  'bên cạnh đó',
  'ngoài ra',
  'hơn nữa',
  'do đó',
  'trước hết',
  'cuối cùng',
  'tóm lại',
  'thêm vào đó',
  'vì vậy',
  'nói tóm lại',
]
const EN_CONNECTORS = [
  'furthermore',
  'moreover',
  'additionally',
  'in conclusion',
  'firstly',
  'secondly',
  'thirdly',
  'lastly',
  'therefore',
  'that being said',
  'in addition',
]
const CONNECTOR_PATTERN = new RegExp(
  `${CONNECTOR_START}(?:${[...VI_CONNECTORS, ...EN_CONNECTORS].sort((a, b) => b.length - a.length).join('|')})${WB_END}`,
  'gu',
)

// Mẫu đồng cảm khuôn mẫu: so khớp trên view đã bỏ dấu, chữ thường, để biến thể nhỏ vẫn trúng.
const VI_PRONOUN = '(?:minh|toi|em|anh|chi|con|to|tui)'
const VI_YOU = '(?:ban|em|anh|chi|cau|me|bo|thay|co|nguoi)'
const empathy = (body: string) => new RegExp(`${WB_START}${body}${WB_END}`, 'gu')
const EMPATHY_PATTERNS: readonly RegExp[] = [
  // "Mình hoàn toàn hiểu (được) cảm xúc của bạn"
  empathy(
    `${VI_PRONOUN} (?:hoan toan |rat |thuc su |that su |co the )?hieu (?:duoc |ro )?(?:cam xuc|cam giac|tam trang|noi buon|su that vong|su buc boi)(?: cua ${VI_YOU})?`,
  ),
  // "Tôi hiểu rằng bạn đang cảm thấy"
  empathy(`${VI_PRONOUN} (?:hoan toan )?hieu (?:rang|la) ${VI_YOU} (?:dang )?(?:cam thay|thay)`),
  // "cảm xúc của bạn là hoàn toàn hợp lý"
  empathy(
    `(?:cam xuc|cam giac)(?: cua ${VI_YOU})?(?: la)? (?:hoan toan |rat )?(?:hop ly|chinh dang|de hieu|binh thuong)`,
  ),
  // "Mình rất trân trọng"
  empathy(`${VI_PRONOUN} (?:rat|vo cung|thuc su|luon|that su) tran trong`),
  // "xin lỗi vì bất kỳ sự bất tiện nào"
  empathy('xin loi vi (?:bat ky|bat ki|moi|nhung) su bat tien'),
  // "cảm ơn bạn đã chia sẻ"
  empathy(`cam on ${VI_YOU} (?:rat nhieu )?(?:vi )?da chia se`),
  // "điều đó hoàn toàn dễ hiểu"
  empathy('dieu (?:do|nay) (?:la )?(?:hoan toan |rat )de hieu'),
  // "I completely understand how you feel"
  empathy("i (?:completely |totally |fully |truly |really |can )?understand how you(?:'re| are)? (?:feel|feeling)"),
  // "I completely understand your feelings" (bản EN của câu đồng cảm khuôn mẫu phổ biến nhất)
  empathy('i (?:completely |totally |fully |truly |really )?understand (?:your|all your) (?:feelings|emotions|frustrations?|concerns?)'),
  // "I understand that you're feeling"
  empathy("i (?:completely |totally |fully |truly )?understand (?:that )?you(?:'re| are) (?:feeling|upset|frustrated|hurt)"),
  // "your feelings are valid"
  empathy(
    '(?:your|these) (?:feelings|emotions|frustrations?|concerns?) (?:are|is) (?:completely |totally |entirely |absolutely |perfectly )?(?:valid|understandable|justified)',
  ),
  // "I truly value" (không bắt "I really appreciate" vì người thật vẫn nói)
  empathy('i (?:truly|deeply|genuinely|sincerely) (?:value|appreciate|cherish)'),
  // "I sincerely apologize for any inconvenience"
  empathy('(?:i )?(?:sincerely |deeply )?apologi[sz]e for any (?:inconvenience|confusion|frustration|misunderstanding)'),
  // "thank you for sharing your feelings"
  empathy('thank you for (?:sharing|expressing|opening up about) (?:this|that|your feelings|how you feel)'),
]

// Tiểu từ, từ đệm và viết tắt khẩu ngữ (so trên chữ thường có dấu, theo từng từ).
const VI_PARTICLES = new Set([
  'à', 'ạ', 'á', 'ả', 'nhé', 'nhá', 'nha', 'nhen', 'nhể', 'mà', 'đi', 'thôi', 'nhỉ', 'hả', 'hở', 'ơi', 'nè',
  'ha', 'hen', 'ừ', 'ừm', 'ờ', 'ui', 'trời', 'hông', 'hem', 'khum', 'hok', 'ko', 'k', 'kh', 'đc', 'dc', 'r',
  'j', 'vs', 'ok', 'oke', 'okela', 'sorry', 'kìa',
  // Không đưa 'đó', 'đâu', 'luôn', 'chứ' vào: văn viết trang trọng cũng dùng nhiều.
])

// Viết tắt kiểu nhắn tin: có một từ là không còn "trau chuốt quá mức".
const TEXTING_ABBREVIATIONS = new Set([
  'ko', 'k', 'kh', 'đc', 'dc', 'r', 'j', 'vs', 'ok', 'oke', 'lol', 'u', 'ur', 'pls', 'plz', 'thx', 'tbh',
  'idk', 'omg', 'btw', 'im', 'ya', 'gonna', 'wanna',
])

const words = (text: string) => text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

// ───────────────── Từng đặc trưng ─────────────────
function scoreLength(text: string, channel: Channel): number {
  const n = [...text.trim()].length
  if (channel === 'email') {
    if (n > WEIGHTS.emailLimits.strong) return WEIGHTS.emailLong.strong
    if (n > WEIGHTS.emailLimits.mild) return WEIGHTS.emailLong.mild
    return 0
  }
  if (n > WEIGHTS.chatLimits.extreme) return WEIGHTS.chatLong.extreme
  if (n > WEIGHTS.chatLimits.strong) return WEIGHTS.chatLong.strong
  if (n > WEIGHTS.chatLimits.mild) return WEIGHTS.chatLong.mild
  return 0
}

function lineMatches(raw: string, pattern: RegExp): string[] {
  return [...raw.matchAll(pattern)].map((m) => m[1]).filter((s): s is string => typeof s === 'string' && s !== '')
}

const BOLD = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__)/g
const HEADING = /^[ \t]*(#{1,6}[ \t]+\S.*?)[ \t]*$/gm
const BULLET = /^[ \t]*([-*•+][ \t]+\S.*?)[ \t]*$/gm
const EMOJI_BULLET = /^[ \t]*((?:✅|☑️?|✔️?|🔹|🔸|🔷|🔶|👉|📌|➡️?|▪️?|▫️?|⭐|✨|💡|🎯|📍|\d️⃣)[ \t]*\S.*?)[ \t]*$/gmu
const NUMBERED = /^[ \t]*(\d{1,2}[.)][ \t]+\S.*?)[ \t]*$/gm

function detectMarkup(raw: string): string[] {
  const spans = [...lineMatches(raw, BOLD), ...lineMatches(raw, HEADING)]
  // Một dòng gạch đầu dòng lẻ có thể là gõ nhầm; từ 2 dòng trở lên mới là danh sách.
  const bullets = lineMatches(raw, BULLET)
  if (bullets.length >= 2) spans.push(...bullets)
  const emojiBullets = lineMatches(raw, EMOJI_BULLET)
  if (emojiBullets.length >= 2) spans.push(...emojiBullets)
  return spans
}

const VI_ORDINALS = new RegExp(`${CONNECTOR_START}(thứ nhất|thứ hai|thứ ba|thứ tư|thứ năm)(?=\\s*,)`, 'gu')
const EN_ORDINALS = new RegExp(`${CONNECTOR_START}(first|second|secondly|third|thirdly|fourth|fourthly)(?=\\s*,)`, 'gu')

function detectListStructure(raw: string, view: TextView, channel: Channel): { hit: boolean; spans: string[] } {
  const spans: string[] = []
  const numbered = lineMatches(raw, NUMBERED)
  if (numbered.length >= 2) spans.push(...numbered)
  // "Thứ nhất, … Thứ hai, …": từ 2 thứ tự khác nhau trở lên mới là liệt kê.
  for (const pattern of [VI_ORDINALS, EN_ORDINALS]) {
    const found = [...view.text.matchAll(pattern)]
    if (new Set(found.map((m) => m[0])).size >= 2) {
      spans.push(...found.map((m) => sliceOriginal(raw, view, m.index, m.index + m[0].length)))
    }
  }
  // Ba đoạn văn trở lên trong một tin chat: người ta không nhắn như viết thư (email thì bình thường).
  const paragraphs = channel === 'chat' ? raw.trim().split(/\n[ \t]*\n/).filter((p) => p.trim() !== '').length : 0
  return { hit: spans.length > 0 || paragraphs >= 3, spans }
}

function detectNoParticles(text: string): boolean {
  if ([...text.trim()].length <= NO_PARTICLES_MIN_CHARS) return false
  return !words(text).some((w) => VI_PARTICLES.has(w))
}

function detectOverPolished(raw: string): string[] {
  const text = raw.trim()
  if ([...text].length < OVER_POLISHED_MIN_CHARS) return []
  if (!/\.$/.test(text) || /\.\.|…/.test(text)) return []
  if (words(text).some((w) => TEXTING_ABBREVIATIONS.has(w))) return []
  const sentences = text.match(/[^.!?\n]+[.!?]+/g)?.map((s) => s.trim()) ?? []
  if (sentences.length < OVER_POLISHED_MIN_SENTENCES) return []
  const allProper = sentences.every((s) => s.endsWith('.') && !s.endsWith('..') && /^\p{Lu}/u.test(s))
  if (!allProper) return []
  const avg = sentences.reduce((sum, s) => sum + [...s].length, 0) / sentences.length
  return avg >= OVER_POLISHED_MIN_AVG_SENTENCE_CHARS ? sentences : []
}

// ───────────────── API ─────────────────
export function detectRobotic(text: string, opts: { channel: Channel; lang: ChatLang }): RoboticReport {
  const raw = typeof text === 'string' ? text : ''
  const { channel, lang } = opts
  const isEmail = channel === 'email'
  const features: RoboticFeature[] = []
  const add = (id: RoboticFeatureId, weight: number, spans: string[] = []) => {
    const w = round2(weight)
    if (w > 0) features.push({ id, weight: w, spans })
  }

  if (raw.trim() === '') return { score: 0, isRobotic: false, features }

  const exactView = buildView(raw, false)
  const foldedView = buildView(raw, true)

  add('length_vs_channel', scoreLength(raw, channel))

  const markup = detectMarkup(raw)
  if (markup.length > 0) {
    const w = markup.length >= 3 ? WEIGHTS.markup.many : WEIGHTS.markup.one
    add('markup', isEmail ? w * WEIGHTS.emailFactor : w, markup)
  }

  const connectors = findMatches(raw, exactView, [CONNECTOR_PATTERN]).spans
  if (connectors.length > 0) {
    const c = WEIGHTS.formalConnectors
    const w = connectors.length >= 3 ? c.many : connectors.length === 2 ? c.two : c.one
    add('formal_connectors', isEmail ? w * WEIGHTS.emailFactor : w, connectors)
  }

  // Văn mẫu đồng cảm thì email cũng vẫn là văn mẫu: không giảm trọng số.
  const empathyHits = findMatches(raw, foldedView, EMPATHY_PATTERNS)
  if (empathyHits.distinct > 0) {
    add('empathy_template', empathyHits.distinct >= 2 ? WEIGHTS.empathyTemplate.many : WEIGHTS.empathyTemplate.one, empathyHits.spans)
  }

  const list = detectListStructure(raw, exactView, channel)
  if (list.hit) add('list_structure', isEmail ? WEIGHTS.listStructure * WEIGHTS.emailFactor : WEIGHTS.listStructure, list.spans)

  if (lang === 'vi' && !isEmail && detectNoParticles(raw)) add('no_particles', WEIGHTS.noParticles)

  if (!isEmail) {
    const polished = detectOverPolished(raw)
    if (polished.length > 0) add('over_polished', WEIGHTS.overPolished, polished)
  }

  const score = round2(Math.min(1, features.reduce((sum, f) => sum + f.weight, 0)))
  return { score, isRobotic: score >= ROBOTIC_THRESHOLD, features }
}

/** Chuẩn hoá để so lặp: bỏ dấu, chữ thường, bỏ dấu câu/ký hiệu (giữ emoji), gộp khoảng trắng. */
function normalizeForSimilarity(text: string): string {
  return (typeof text === 'string' ? text : '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}\p{Extended_Pictographic}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function bigrams(chars: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (let i = 0; i < chars.length - 1; i++) {
    const key = chars[i] + chars[i + 1]
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** Độ giống 0..1 (hệ số Dice trên cặp ký tự), không phân biệt hoa thường, dấu, dấu câu, khoảng trắng. Chuỗi rỗng → 0. */
export function messageSimilarity(a: string, b: string): number {
  const x = [...normalizeForSimilarity(a)]
  const y = [...normalizeForSimilarity(b)]
  if (x.length === 0 || y.length === 0) return 0
  if (x.join('') === y.join('')) return 1
  if (x.length < 2 || y.length < 2) return 0
  const bx = bigrams(x)
  const by = bigrams(y)
  let overlap = 0
  for (const [key, count] of bx) overlap += Math.min(count, by.get(key) ?? 0)
  return round2((2 * overlap) / (x.length - 1 + (y.length - 1)))
}

export function isNearRepeat(
  message: string,
  previousUserMessages: readonly string[],
  threshold: number = REPEAT_THRESHOLD,
): boolean {
  return previousUserMessages.some((prev) => messageSimilarity(message, prev) >= threshold)
}
