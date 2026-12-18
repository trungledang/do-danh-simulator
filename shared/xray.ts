// Soi từng câu (X-Ray, v3.0 W3 F57, blueprint §6 mục 4 và §7 ca 20). Hàm thuần, tất định, dùng chung FE và BE.
// Hai nguồn:
// 1) CODE: luật tất định bắt câu đổ lỗi, chống chế (đỏ), câu văn mẫu, câu rỗng (vàng). Đây là SÀN: AI không gỡ được.
// 2) AI: chỉ giữ mục có câu trích NGUYÊN VĂN trong thư (kiểm bằng code), giống luật bằng chứng của W1.
// Trùng chỗ thì mức nặng hơn thắng (đỏ > vàng > xanh; cùng mức thì code thắng), nên AI không thể "khen"
// một câu đổ lỗi thành xanh (chống nịnh, research-global §2).
// Vị trí tính trên văn bản ĐÃ TRIM, theo code unit như String.slice (hợp đồng XRayHighlight).
// Không dùng \b quanh chữ tiếng Việt (common_errors.md): ranh giới là đầu chuỗi, khoảng trắng hoặc dấu câu.
import type { ChatLang, RehearsalChannel, XRayHighlight, XRayKind, XRayTone } from './contract'
import { PRESEND_LIMITS } from './contract'
import { detectRobotic } from './robotic'

export interface SentenceSpan {
  start: number
  end: number
  /** đoạn văn thứ mấy (0 = đoạn đầu), các đoạn cách nhau bằng một hay nhiều dòng trống */
  paragraph: number
}

/** Tối đa số mục trả ra (hợp đồng W3). */
export const XRAY_MAX_ITEMS = 12
/** Câu trích của AI ngắn hơn thế này thì không đủ để chỉ ra một chỗ trong thư. */
const MIN_AI_QUOTE_CHARS = 3
/** Đọc tối đa ngần này mục AI trả về (chặn output phình to). */
const MAX_AI_ITEMS = 40

const TERMINATORS = '.!?…'
const CLOSERS = `"'”’)]»`
const PARAGRAPH_BREAK = /\n[ \t\r\f\v]*(?:\n[ \t\r\f\v]*)+/g

/** Tách câu trên văn bản đã trim. Câu kết thúc ở . ! ? … (theo sau là khoảng trắng hoặc hết đoạn) hoặc ở xuống dòng. */
export function splitSentences(text: string): SentenceSpan[] {
  const t = typeof text === 'string' ? text.trim() : ''
  const out: SentenceSpan[] = []
  const paragraphs: [number, number][] = []
  let from = 0
  for (const m of t.matchAll(PARAGRAPH_BREAK)) {
    paragraphs.push([from, m.index])
    from = m.index + m[0].length
  }
  paragraphs.push([from, t.length])

  let paragraph = 0
  for (const [ps, pe] of paragraphs) {
    const before = out.length
    const push = (a: number, b: number) => {
      while (a < b && /\s/.test(t[a])) a++
      while (b > a && /\s/.test(t[b - 1])) b--
      if (b > a) out.push({ start: a, end: b, paragraph })
    }
    let start = ps
    let i = ps
    while (i < pe) {
      const ch = t[i]
      if (ch === '\n') {
        push(start, i)
        start = i + 1
        i++
        continue
      }
      if (TERMINATORS.includes(ch)) {
        let j = i + 1
        while (j < pe && TERMINATORS.includes(t[j])) j++
        while (j < pe && CLOSERS.includes(t[j])) j++
        if (j >= pe || /\s/.test(t[j])) {
          push(start, j)
          start = j
        }
        i = j
        continue
      }
      i++
    }
    push(start, pe)
    if (out.length > before) paragraph++
  }
  return out
}

// ───────────────── Luật code ─────────────────
const B = `(?:^|[\\s,.;:!?"'(“‘…\\-–—])` // đầu từ
const E = `(?=$|[\\s,.;:!?"')”’…\\-–—])` // cuối từ
const phrase = (body: string) => new RegExp(`${B}(?:${body})${E}`, 'u')
const opening = (body: string) => new RegExp(`^(?:${body})${E}`, 'u')

const VI_PERSON = '(?:anh|em|chị|mày|bạn|cậu|ông|bà|mẹ|bố|con)'
const VI_SELF = '(?:mình|tôi|tao|tớ|em|anh)'

const RULES: readonly { tone: XRayTone; kind: XRayKind; patterns: readonly RegExp[] }[] = [
  {
    tone: 'red',
    kind: 'blame',
    patterns: [
      phrase(`${VI_PERSON} cũng có lỗi`),
      phrase('cũng tại'),
      phrase('ai bảo'),
      phrase('lỗi (?:đâu|không) phải (?:của|tại)'),
      phrase(`không phải (?:lỗi|tại) ${VI_SELF}`),
      phrase('you made me'),
      phrase("(?:it's|it is|it was) your fault"),
      phrase("if you hadn't"),
      phrase('if you had just'),
      phrase('you should have'),
      phrase('you never'),
      phrase('you always'),
      phrase('to be fair, you'),
    ],
  },
  {
    tone: 'red',
    kind: 'defensive',
    patterns: [
      opening('nhưng (?:mà )?(?:em|anh|mình|tôi|tao|tớ|con|chị) (?:bận|mệt|đâu|cũng|chỉ|đã|có)'),
      opening('but i was'),
      opening('i only did it because'),
      opening('i was just'),
    ],
  },
  {
    tone: 'yellow',
    kind: 'empty',
    patterns: [
      phrase('mong (?:anh|em|chị|bạn|mẹ|bố|thầy|cô) hiểu cho'),
      phrase('thôi thì'),
      phrase('dù sao thì'),
      phrase('hope this (?:email|message) finds you well'),
      phrase('anyway,'),
      phrase('at the end of the day'),
    ],
  },
]

const FIX: Readonly<Record<ChatLang, Partial<Record<XRayKind, string>>>> = Object.freeze({
  vi: {
    blame: 'Bỏ câu quy lỗi, nói về việc mình làm và cảm xúc của người kia.',
    defensive: 'Đừng thanh minh ở đây: nhận phần của mình trước, lý do để sau nếu người kia hỏi.',
    template: 'Câu này nghe như văn mẫu: nói cụ thể người kia buồn vì chuyện gì.',
    empty: 'Câu này chưa nói được gì: thay bằng một việc cụ thể bạn sẽ làm.',
  },
  en: {
    blame: 'Drop the blame: talk about what you did and how they felt.',
    defensive: 'Skip the excuse here: own your part first, explain later if they ask.',
    template: 'This sounds like a template: say exactly what upset them.',
    empty: 'This line says nothing yet: swap it for one concrete thing you will do.',
  },
})

const forMatch = (s: string) => s.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')

/** Mục do luật code bắt được: mỗi câu tối đa một mục, đánh dấu cả câu. */
export function codeHighlights(text: string, opts: { lang: ChatLang; channel: RehearsalChannel }): XRayHighlight[] {
  const t = typeof text === 'string' ? text.trim() : ''
  if (t === '') return []
  const sentences = splitSentences(t)
  const found = new Map<number, { tone: XRayTone; kind: XRayKind }>()
  sentences.forEach((s, i) => {
    const body = forMatch(t.slice(s.start, s.end))
    for (const rule of RULES) {
      if (rule.patterns.some((p) => p.test(body))) {
        found.set(i, { tone: rule.tone, kind: rule.kind })
        return
      }
    }
  })
  // Câu đồng cảm khuôn mẫu: dùng lại bộ đo văn mẫu (shared/robotic.ts), đánh dấu câu chứa đoạn bị bắt.
  const template = detectRobotic(t, { channel: opts.channel, lang: opts.lang }).features.find((f) => f.id === 'empathy_template')
  for (const span of template?.spans ?? []) {
    for (let at = t.indexOf(span); at >= 0 && span !== ''; at = t.indexOf(span, at + span.length)) {
      const i = sentences.findIndex((s) => at >= s.start && at < s.end)
      if (i >= 0 && !found.has(i)) found.set(i, { tone: 'yellow', kind: 'template' })
    }
  }
  return [...found.entries()]
    .sort(([a], [b]) => a - b)
    .map(([i, { tone, kind }]) => {
      const s = sentences[i]
      const h: XRayHighlight = { start: s.start, end: s.end, paragraph: s.paragraph, tone, kind, source: 'code' }
      const fix = FIX[opts.lang][kind]
      if (fix) h.fix = fix
      return h
    })
}

// ───────────────── Mục do AI chỉ ra ─────────────────
const TONES: readonly XRayTone[] = ['red', 'yellow', 'green']
const KINDS: readonly XRayKind[] = [
  'blame',
  'defensive',
  'contempt',
  'minimize',
  'empty',
  'template',
  'responsibility',
  'empathy',
  'repair',
  'boundary',
  'question',
]

/** Bản chữ thường NFC, gộp khoảng trắng, kèm vị trí gốc của từng code unit để trả về đúng chỗ trong văn bản. */
interface View {
  text: string
  starts: number[]
  ends: number[]
}
const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu

function buildView(raw: string): View {
  let text = ''
  const starts: number[] = []
  const ends: number[] = []
  let lastWasSpace = false
  for (const m of raw.matchAll(CLUSTER)) {
    const s = m.index
    const e = s + m[0].length
    if (/^\s/u.test(m[0])) {
      if (lastWasSpace) {
        ends[ends.length - 1] = e
        continue
      }
      lastWasSpace = true
      text += ' '
      starts.push(s)
      ends.push(e)
      continue
    }
    lastWasSpace = false
    const n = forMatch(m[0])
    for (let k = 0; k < n.length; k++) {
      text += n[k]
      starts.push(s)
      ends.push(e)
    }
  }
  return { text, starts, ends }
}

const QUOTE_EDGES = /^["'“”‘’«»\s]+|["'“”‘’«»\s]+$/gu
const clipChars = (s: string, max: number) => {
  const chars = [...s]
  return chars.length <= max ? s : chars.slice(0, max - 1).join('').trimEnd() + '…'
}

/** Tìm câu trích trong văn bản: đúng nguyên văn trước, rồi không phân biệt hoa thường (NFC, gộp khoảng trắng). */
function locate(t: string, view: View, quote: string): [number, number] | null {
  const exact = t.indexOf(quote)
  if (exact >= 0) return [exact, exact + quote.length]
  const q = forMatch(quote).trim().replace(QUOTE_EDGES, '')
  if ([...q].length < MIN_AI_QUOTE_CHARS) return null
  const at = view.text.indexOf(q)
  if (at < 0) return null
  return [view.starts[at], view.ends[at + q.length - 1]]
}

/** Giữ mục AI có câu trích thật sự nằm trong văn bản; bỏ mục sai dạng, tone/kind lạ. Không bao giờ throw. */
export function fromAiHighlights(text: string, items: unknown): XRayHighlight[] {
  const t = typeof text === 'string' ? text.trim() : ''
  if (t === '' || !Array.isArray(items)) return []
  const sentences = splitSentences(t)
  let view: View | null = null
  const out: XRayHighlight[] = []
  for (const item of items.slice(0, MAX_AI_ITEMS)) {
    if (typeof item !== 'object' || item === null) continue
    const { quote, tone, kind, fix } = item as Record<string, unknown>
    if (typeof quote !== 'string' || !TONES.includes(tone as XRayTone) || !KINDS.includes(kind as XRayKind)) continue
    const q = quote.trim()
    if ([...q].length < MIN_AI_QUOTE_CHARS) continue
    view ??= buildView(t)
    const span = locate(t, view, q)
    if (!span) continue
    const [start, end] = span
    const paragraph = sentences.find((s) => start < s.end)?.paragraph ?? sentences.at(-1)?.paragraph ?? 0
    const h: XRayHighlight = { start, end, paragraph, tone: tone as XRayTone, kind: kind as XRayKind, source: 'ai' }
    const cleanFix = typeof fix === 'string' ? clipChars(fix.trim(), PRESEND_LIMITS.fix) : ''
    if (cleanFix !== '') h.fix = cleanFix
    out.push(h)
  }
  return out
}

// ───────────────── Gộp ─────────────────
const SEVERITY: Readonly<Record<XRayTone, number>> = { red: 3, yellow: 2, green: 1 }

/** Không chồng nhau, xếp theo vị trí, tối đa 12. Trùng chỗ: mức nặng hơn thắng, cùng mức thì code thắng. */
export function mergeHighlights(code: readonly XRayHighlight[], ai: readonly XRayHighlight[]): XRayHighlight[] {
  const ranked = [...code, ...ai]
    .filter((h) => h.end > h.start)
    .map((h, order) => ({ h, order }))
    .sort(
      (x, y) =>
        SEVERITY[y.h.tone] - SEVERITY[x.h.tone] ||
        Number(x.h.source === 'ai') - Number(y.h.source === 'ai') ||
        x.h.start - y.h.start ||
        x.order - y.order,
    )
  const kept: XRayHighlight[] = []
  for (const { h } of ranked) {
    if (kept.length >= XRAY_MAX_ITEMS) break
    if (kept.some((k) => h.start < k.end && k.start < h.end)) continue
    kept.push(h)
  }
  return kept.sort((a, b) => a.start - b.start)
}

/** X-Ray của một văn bản: luật code làm sàn, cộng mục AI đã kiểm câu trích. */
export function buildXRay(text: string, aiItems: unknown, opts: { lang: ChatLang; channel: RehearsalChannel }): XRayHighlight[] {
  return mergeHighlights(codeHighlights(text, opts), fromAiHighlights(text, aiItems))
}
