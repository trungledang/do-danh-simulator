// Nhịp trả lời nhiều bong bóng (V3): nhân vật nhắn 1–4 tin ngắn như người thật.
// Hàm thuần, dùng chung FE và BE. Output của AI là dữ liệu chưa tin cậy: không bao giờ throw.
// Cơ sở: research-china.md §3 (yychat, 冰石机器人): độ trễ theo độ dài, gộp tin nhắn dồn của người chơi.
import type { Emotion } from './contract'

export type BubbleReaction = '👍' | '🙂' | '😂'
export const BUBBLE_REACTIONS: readonly BubbleReaction[] = ['👍', '🙂', '😂']

export interface ReplyBubble {
  text: string
  delayMs: number
  reaction?: BubbleReaction
}

// Kẹp cứng để chặn lỗi cũ: AI lặp lại cả đoạn trả lời dài.
export const BUBBLE_LIMITS = { maxBubbles: 4, maxCharsPerBubble: 180, maxTotalChars: 450 } as const

export type ReplyPace = 'natural' | 'fast'

interface PaceOptions {
  pace: ReplyPace
  reducedMotion: boolean
  rand: () => number
}

type CleanBubble = { text: string; reaction?: BubbleReaction }

const MAX_BUBBLES_BY_EMOTION: Record<Emotion, number> = {
  furious: 1,
  angry: 2,
  sulky: 3,
  softening: 4,
  happy: 4,
}

const NATURAL_BASE_MS = 600
const NATURAL_PER_CHAR_MS = 35
const NATURAL_MIN_MS = 800
const NATURAL_MAX_MS = 3500
const JITTER_RATIO = 0.2
const FAST_RATIO = 0.4
const FAST_MIN_MS = 300
const REACTION_ONLY_CHARS = 4
const SEEN_SCORE_BELOW = 20
const SEEN_MIN_MS = 1500
const SEEN_RANGE_MS = 1000
const BURST_WINDOW_MS = 2500
// Phần còn lại của ngân sách tổng quá ngắn thì bỏ hẳn bong bóng thay vì cắt còn một mẩu vô nghĩa.
const MIN_TAIL_CHARS = 20

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

// Đếm theo code point (không theo đơn vị UTF-16) để emoji tính là 1 và tiếng Việt có dấu không bị cắt đôi.
const toChars = (s: string) => Array.from(s)
const charCount = (s: string) => toChars(s).length

const SENTENCE_END = /[.!?…]$/u
const isSpace = (c: string) => /\s/u.test(c)

// Rand ngoài [0, 1) hoặc NaN thì kéo về khoảng hợp lệ, để độ trễ không bao giờ vượt ±20%.
function safeRand(rand: () => number): number {
  const r = rand()
  if (!Number.isFinite(r)) return 0.5
  return clamp(r, 0, 1)
}

export function maxBubblesFor(emotion: Emotion): number {
  return MAX_BUBBLES_BY_EMOTION[emotion] ?? BUBBLE_LIMITS.maxBubbles
}

function asReaction(value: unknown): BubbleReaction | undefined {
  return typeof value === 'string' && (BUBBLE_REACTIONS as readonly string[]).includes(value)
    ? (value as BubbleReaction)
    : undefined
}

// Bong bóng chỉ có một emoji phản ứng (kể cả kèm biến thể U+FE0F hay màu da) → phản ứng.
function reactionFromText(text: string): BubbleReaction | undefined {
  return asReaction(text.replace(/\uFE0F|\p{Emoji_Modifier}/gu, ''))
}

// Khoá so trùng: bỏ hoa thường, dấu câu, ký hiệu và khoảng trắng. Giữ dấu tiếng Việt vì "má" khác "mà".
function dedupeKey(b: CleanBubble): string {
  const key = b.text.normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}\s\uFE0F]/gu, '')
  if (key !== '') return key
  return b.text === '' ? `reaction:${b.reaction ?? ''}` : `raw:${b.text}`
}

// Đọc một phần tử thô thành bong bóng sạch, hoặc null nếu không dùng được.
function readItem(item: unknown): CleanBubble | null {
  let rawText: unknown
  let rawReaction: unknown
  if (typeof item === 'string') {
    rawText = item
  } else if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
    const obj = item as Record<string, unknown>
    rawText = obj.text
    rawReaction = obj.reaction
  } else {
    return null
  }
  const text = typeof rawText === 'string' ? rawText.normalize('NFC').trim() : ''
  if (typeof rawText !== 'string' && rawText !== undefined) return null
  const fromText = reactionFromText(text)
  if (fromText) return { text: '', reaction: fromText }
  const reaction = asReaction(rawReaction)
  if (text === '') return reaction ? { text: '', reaction } : null
  return reaction ? { text, reaction } : { text }
}

function readItems(raw: unknown): CleanBubble[] {
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' || (typeof raw === 'object' && raw !== null) ? [raw] : []
  const out: CleanBubble[] = []
  for (const item of items) {
    const b = readItem(item)
    if (b) out.push(b)
  }
  return out
}

// Tách theo ranh giới câu: sau . ! ? … có khoảng trắng, hoặc xuống dòng.
function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s !== '')
}

// Cắt tại ranh giới từ, không bao giờ cắt giữa một từ (trừ khi cả đoạn là một "từ" dài hơn giới hạn).
function cutToWord(chars: string[], budget: number): string {
  if (chars.length <= budget) return chars.join('').trim()
  if (isSpace(chars[budget])) return chars.slice(0, budget).join('').trim()
  let end = budget
  while (end > 0 && !isSpace(chars[end - 1])) end--
  if (end === 0) return chars.slice(0, budget).join('').trim()
  return chars.slice(0, end).join('').trim()
}

// Cắt còn ≤ max code point. Ưu tiên ranh giới câu; cắt giữa câu thì thêm "…" (vẫn nằm trong max).
function cutText(text: string, max: number): string {
  const chars = toChars(text)
  if (chars.length <= max) return text
  // Ranh giới câu cuối cùng nằm trọn trong giới hạn.
  for (let i = max - 1; i > 0; i--) {
    if (/[.!?…]/u.test(chars[i]) && (i + 1 >= chars.length || isSpace(chars[i + 1]))) {
      const head = chars.slice(0, i + 1).join('').trim()
      if (charCount(head) >= Math.floor(max / 2)) return head
      break
    }
  }
  const cut = cutToWord(chars, max - 1).replace(/[\s,;:\-–—]+$/u, '')
  // Toàn dấu phân cách: cắt cứng, để không làm mất bong bóng duy nhất.
  if (cut === '') return `${chars.slice(0, max - 1).join('').trim()}…`
  return SENTENCE_END.test(cut) ? cut : `${cut}…`
}

// Bong bóng quá dài: tách thành từng câu, rồi gộp lại các câu liền kề ngắn nhất khi vượt số bong bóng cho phép.
function splitLongBubble(b: CleanBubble, budget: number): CleanBubble[] {
  const max = BUBBLE_LIMITS.maxCharsPerBubble
  if (charCount(b.text) <= max) return [b]
  const pieces = splitSentences(b.text).map((s) => (charCount(s) > max ? cutText(s, max) : s)).filter((s) => s !== '')
  while (pieces.length > budget) {
    let best = -1
    let bestLen = Infinity
    for (let i = 0; i < pieces.length - 1; i++) {
      const len = charCount(pieces[i]) + 1 + charCount(pieces[i + 1])
      if (len <= max && len < bestLen) {
        best = i
        bestLen = len
      }
    }
    if (best < 0) break
    pieces.splice(best, 2, `${pieces[best]} ${pieces[best + 1]}`)
  }
  return pieces.map((text, i) => (i === 0 && b.reaction ? { text, reaction: b.reaction } : { text }))
}

export function clampReplies(raw: unknown, emotion: Emotion): CleanBubble[] {
  const maxCount = Math.min(BUBBLE_LIMITS.maxBubbles, maxBubblesFor(emotion))

  // 1. Đọc, bỏ rỗng, bỏ trùng và gần trùng với bong bóng trước.
  const seen = new Set<string>()
  const unique: CleanBubble[] = []
  for (const b of readItems(raw)) {
    const key = dedupeKey(b)
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(b)
  }

  // 2. Tách bong bóng quá dài theo câu, cắt từng bong bóng ≤ 180, bỏ trùng lần nữa sau khi tách.
  const pieces: CleanBubble[] = []
  const pieceKeys = new Set<string>()
  for (const b of unique) {
    for (const p of splitLongBubble(b, maxCount)) {
      const text = cutText(p.text, BUBBLE_LIMITS.maxCharsPerBubble)
      if (text === '' && !p.reaction) continue
      const piece: CleanBubble = p.reaction ? { text, reaction: p.reaction } : { text }
      const key = dedupeKey(piece)
      if (pieceKeys.has(key)) continue
      pieceKeys.add(key)
      pieces.push(piece)
    }
  }

  // 3. Giữ tối đa số bong bóng theo cảm xúc, rồi giữ tổng ≤ 450: bỏ bong bóng cuối, cắt bong bóng cuối cùng còn lại.
  const out: CleanBubble[] = []
  let total = 0
  for (const p of pieces.slice(0, maxCount)) {
    const len = charCount(p.text)
    if (total + len <= BUBBLE_LIMITS.maxTotalChars) {
      out.push(p)
      total += len
      continue
    }
    const remaining = BUBBLE_LIMITS.maxTotalChars - total
    if (remaining >= MIN_TAIL_CHARS) {
      const text = cutText(p.text, remaining)
      if (text !== '') out.push(p.reaction ? { text, reaction: p.reaction } : { text })
    }
    break
  }
  return out
}

export function bubbleDelayMs(text: string, opts: PaceOptions): number {
  if (opts.reducedMotion) return 0
  const chars = text === '' ? REACTION_ONLY_CHARS : charCount(text)
  const base = clamp(NATURAL_BASE_MS + NATURAL_PER_CHAR_MS * chars, NATURAL_MIN_MS, NATURAL_MAX_MS)
  const jittered = base * (1 - JITTER_RATIO + 2 * JITTER_RATIO * safeRand(opts.rand))
  if (opts.pace === 'fast') return Math.max(FAST_MIN_MS, Math.round(jittered * FAST_RATIO))
  return Math.round(jittered)
}

export function withDelays(bubbles: CleanBubble[], opts: PaceOptions): ReplyBubble[] {
  return bubbles.map((b) => {
    const delayMs = bubbleDelayMs(b.text, opts)
    return b.reaction ? { text: b.text, delayMs, reaction: b.reaction } : { text: b.text, delayMs }
  })
}

// "Đã xem" mà chưa trả lời: tín hiệu lạnh lùng khi điểm tha thứ rất thấp.
export function seenPauseMs(score: number, opts: PaceOptions): number {
  if (!(score < SEEN_SCORE_BELOW) || opts.pace !== 'natural' || opts.reducedMotion) return 0
  return SEEN_MIN_MS + Math.round(SEEN_RANGE_MS * Math.min(safeRand(opts.rand), 0.999))
}

export function bubblesToText(bubbles: ReadonlyArray<CleanBubble>): string {
  return bubbles
    .map((b) => (b.text !== '' ? b.text : (b.reaction ?? '')))
    .filter((t) => t !== '')
    .join('\n')
}

// Người chơi nhắn dồn nhiều tin trong cửa sổ ngắn → gộp thành một lượt để chấm điểm một lần.
export function mergeUserBurst(messages: ReadonlyArray<{ text: string; sentAt: number }>, windowMs: number = BURST_WINDOW_MS): string[] {
  const turns: string[][] = []
  let lastSentAt = -Infinity
  for (const m of messages) {
    const text = typeof m.text === 'string' ? m.text.trim() : ''
    if (text === '') continue
    if (turns.length > 0 && m.sentAt - lastSentAt <= windowMs) turns[turns.length - 1].push(text)
    else turns.push([text])
    lastSentAt = m.sentAt
  }
  return turns.map((t) => t.join('\n'))
}
