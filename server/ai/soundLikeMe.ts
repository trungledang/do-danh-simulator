import type { ChatLang, RehearsalChannel } from '../../shared/contract'
import { detectRobotic } from '../../shared/robotic'
import { detectCrisis } from '../../shared/safety'

// Bộ lọc "nghe như mình" cho câu AI viết lại thay người dùng (W3 /api/presend, W4 /api/rehearsal/autopsy).
// research-global §3: bản viết lại dài hơn 2 lần, nghe như văn mẫu là đã thành giọng người khác, bỏ.
// research-china §2: công cụ tốt đưa bản an toàn hơn, không viết lại thành giọng khác.

/** Dài quá 2 lần bản gốc + 40 ký tự là đã viết lại, không còn là sửa nhẹ. +40 để tin rất ngắn vẫn thêm được một vế. */
export const REWRITE_LENGTH = Object.freeze({ ratio: 2, slack: 40 })

const chars = (s: string) => [...s].length

/** Giống nhau khi bỏ khác biệt hoa thường, khoảng trắng và dạng Unicode. */
export const sameText = (a: string, b: string) =>
  a.normalize('NFC').toLowerCase().replace(/\s+/g, '') === b.normalize('NFC').toLowerCase().replace(/\s+/g, '')

export interface RewriteFilterOptions {
  channel: RehearsalChannel
  lang: ChatLang
  /** giữ tối đa bao nhiêu bản */
  max: number
}

/**
 * Bỏ bản không phải chuỗi, rỗng, trùng bản gốc, dài quá 2× + 40, nghe như văn mẫu (`detectRobotic` theo kênh),
 * có dấu hiệu khủng hoảng, trùng nhau; giữ tối đa `max` bản, đã trim. Không bao giờ throw.
 */
export function filterRewrites(raw: unknown, original: string, opts: RewriteFilterOptions): string[] {
  if (!Array.isArray(raw)) return []
  const maxLength = REWRITE_LENGTH.ratio * chars(original) + REWRITE_LENGTH.slack
  const out: string[] = []
  for (const item of raw) {
    if (out.length >= opts.max) break
    if (typeof item !== 'string') continue
    const s = item.trim()
    if (s === '' || sameText(s, original) || chars(s) > maxLength) continue
    if (detectRobotic(s, opts).isRobotic || detectCrisis(s)) continue
    if (out.some((o) => sameText(o, s))) continue
    out.push(s)
  }
  return out
}
