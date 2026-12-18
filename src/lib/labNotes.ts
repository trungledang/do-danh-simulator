import { NOTE_LIMITS, type AutopsyTurn, type NoteInput, type PlaybookCard } from '../../shared/contract'
import type { UiLang } from '../i18n'

// Dựng ghi chú cho sổ tay từ thẻ chiêu (Ghim) và câu viết lại sau trận (Lưu vào sổ tay). Hàm thuần.

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`)

/** Ghim thẻ chiêu: tiêu đề thẻ, nội dung là câu sai, câu đỉnh và cơ chế theo ngôn ngữ đang xem. */
export function playbookPinNote(card: PlaybookCard, lang: UiLang): NoteInput {
  const t = card[lang]
  return {
    kind: 'playbook_pin',
    title: clip(t.title, NOTE_LIMITS.title),
    content: clip(`✗ ${t.bad}\n✓ ${t.good}\n→ ${t.mechanism}`, NOTE_LIMITS.content),
    tags: [card.principle],
    dossierId: null,
  }
}

/** Lưu câu viết lại: tiêu đề là tên nguyên lý (hoặc vài chữ đầu nếu không có), gắn hồ sơ nếu phiên tập với người quen. */
export function rewriteNote(turn: AutopsyTurn & { rewrite: string }, principleLabel: string, dossierId?: string): NoteInput {
  const title = principleLabel.trim() || turn.rewrite.split(/\s+/).slice(0, 8).join(' ')
  return {
    kind: 'phrase',
    title: clip(title, NOTE_LIMITS.title),
    content: clip(turn.rewrite, NOTE_LIMITS.content),
    tags: [turn.principle],
    dossierId: dossierId ?? null,
  }
}

/** Ô nhãn "a, b, c" → tối đa NOTE_LIMITS.tags nhãn, bỏ trống và trùng, mỗi nhãn ≤ NOTE_LIMITS.tag ký tự. */
export function parseTags(text: string): string[] {
  const tags: string[] = []
  for (const raw of text.split(',')) {
    const tag = raw.trim().replace(/^#/, '').slice(0, NOTE_LIMITS.tag).trim()
    if (tag && !tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag)
    if (tags.length === NOTE_LIMITS.tags) break
  }
  return tags
}
