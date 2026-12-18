import type { ChatLang, ChatMessage } from '../../shared/contract'

// Trí nhớ cuộn của chế độ Không giới hạn (v3.0 W1, F46). Gửi cả trăm lượt cho AI thì tốn và AI lẫn chi tiết,
// nên chỉ gửi "cửa sổ" các lượt gần nhất + một đoạn tóm tắt những lượt cũ.
// Quy tắc thuần theo số lượt: cửa sổ đầy 12 lượt thì gộp 10 lượt cũ nhất vào tóm tắt, giữ lại 2 lượt.
// Tóm tắt dựng bằng code (tất định, không tốn thêm lần gọi AI, không bịa); xem DECISIONS.md.

export const MEMORY_WINDOW_TURNS = 12
const KEEP_TURNS = 2
const FOLD_STEP = MEMORY_WINDOW_TURNS - KEEP_TURNS
const QUOTE_CHARS = 80
const MAX_SUMMARY_CHARS = 700

/** Sau lượt thứ T, các lượt 1..summarizedTurns(T) đã nằm trong tóm tắt, không còn trong cửa sổ. */
export function summarizedTurns(turnIndex: number): number {
  if (turnIndex < MEMORY_WINDOW_TURNS) return 0
  return FOLD_STEP * Math.floor((turnIndex - KEEP_TURNS) / FOLD_STEP)
}

const quote = (text: string) => {
  const t = text.replace(/\s+/g, ' ').trim()
  const chars = [...t]
  return `“${chars.length > QUOTE_CHARS ? `${chars.slice(0, QUOTE_CHARS - 1).join('')}…` : t}”`
}

const WORDS: Record<ChatLang, { turns: (n: number) => string; player: string; partner: (name: string) => string }> = {
  vi: {
    turns: (n) => `Tới lượt ${n}:`,
    player: 'Người chơi từng nhắn',
    partner: (name) => `${name} từng nhắn`,
  },
  en: {
    turns: (n) => `Up to turn ${n}:`,
    player: 'The player wrote',
    partner: (name) => `${name} wrote`,
  },
}

/** Tóm tắt các tin bị gộp: vài câu gần nhất của mỗi bên, nối sau tóm tắt cũ; cắt phần cũ nhất nếu quá dài. */
export function buildSummary(
  previous: string | null,
  folded: readonly ChatMessage[],
  opts: { lang: ChatLang; partnerName: string; uptoTurn: number },
): string {
  const w = WORDS[opts.lang]
  const pick = (role: ChatMessage['role'], n: number) =>
    folded
      .filter((m) => m.role === role)
      .slice(-n)
      .map((m) => quote(m.text))
  const player = pick('user', 3)
  const partner = pick('partner', 2)
  const parts = [w.turns(opts.uptoTurn)]
  if (player.length > 0) parts.push(`${w.player}: ${player.join(' · ')}.`)
  if (partner.length > 0) parts.push(`${w.partner(opts.partnerName)}: ${partner.join(' · ')}.`)
  const fresh = parts.join(' ')
  // Mỗi lần gộp là một dòng; quá dài thì bỏ dòng cũ nhất (giữ phần gần đây, AI cần nó hơn).
  const lines = [...(previous ? previous.split('\n') : []), fresh]
  while (lines.length > 1 && [...lines.join('\n')].length > MAX_SUMMARY_CHARS) lines.shift()
  const text = lines.join('\n')
  const chars = [...text]
  return chars.length > MAX_SUMMARY_CHARS ? `${chars.slice(0, MAX_SUMMARY_CHARS - 1).join('')}…` : text
}

export interface Memory {
  window: ChatMessage[]
  summary: string | null
}

/**
 * Thêm một lượt vào trí nhớ. Nếu lượt này làm cửa sổ đầy, gộp phần cũ vào tóm tắt.
 * window phải là các tin SAU phần đã tóm tắt (lượt đầu: có cả câu mở đầu).
 */
export function appendTurn(
  mem: Memory,
  turn: { user: string; partner: string; turnIndex: number },
  opts: { lang: ChatLang; partnerName: string },
): Memory {
  const window: ChatMessage[] = [...mem.window, { role: 'user', text: turn.user }, { role: 'partner', text: turn.partner }]
  const before = summarizedTurns(turn.turnIndex - 1)
  const after = summarizedTurns(turn.turnIndex)
  if (after === before) return { window, summary: mem.summary }
  const keep = window.slice(-KEEP_TURNS * 2)
  const folded = window.slice(0, window.length - keep.length)
  return { window: keep, summary: buildSummary(mem.summary, folded, { ...opts, uptoTurn: after }) }
}
