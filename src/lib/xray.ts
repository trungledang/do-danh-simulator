import type { XRayHighlight } from '../../shared/contract'

// X-Ray (v3.0 W3): cắt văn bản thành các đoạn thường và đoạn được soi. Hàm thuần, không tin dữ liệu server mù quáng.

export type XRaySegment = { kind: 'plain'; text: string } | { kind: 'mark'; text: string; highlight: XRayHighlight }

const isValid = (h: XRayHighlight, length: number) =>
  Number.isInteger(h.start) && Number.isInteger(h.end) && h.start >= 0 && h.end <= length && h.start < h.end

/**
 * Các đoạn theo thứ tự trong `text` (văn bản đã trim, vị trí như String.slice). Mục lệch ra ngoài văn bản
 * hoặc rỗng thì bỏ; server hứa không chồng nhau, nếu vẫn chồng thì giữ mục bắt đầu trước.
 */
export function segmentXRay(text: string, highlights: readonly XRayHighlight[] | undefined): XRaySegment[] {
  const marks = (highlights ?? []).filter((h) => isValid(h, text.length)).toSorted((a, b) => a.start - b.start || a.end - b.end)
  const segments: XRaySegment[] = []
  let cursor = 0
  for (const h of marks) {
    if (h.start < cursor) continue // chồng lên mục trước
    if (h.start > cursor) segments.push({ kind: 'plain', text: text.slice(cursor, h.start) })
    segments.push({ kind: 'mark', text: text.slice(h.start, h.end), highlight: h })
    cursor = h.end
  }
  if (cursor < text.length || segments.length === 0) segments.push({ kind: 'plain', text: text.slice(cursor) })
  return segments
}

/** Kiểu của từng màu: nền nhạt + gạch chân riêng (lượn sóng, đứt, liền) + ký hiệu, để không chỉ dựa vào màu. */
export const XRAY_STYLE = {
  red: { icon: '✗', mark: 'bg-emotion-furious-soft decoration-emotion-furious decoration-wavy', text: 'text-emotion-furious', chip: 'bg-emotion-furious-soft text-emotion-furious' },
  yellow: { icon: '~', mark: 'bg-caution-soft decoration-caution decoration-dashed', text: 'text-caution', chip: 'bg-caution-soft text-caution' },
  green: { icon: '✓', mark: 'bg-emotion-happy-soft decoration-emotion-happy decoration-solid', text: 'text-emotion-happy', chip: 'bg-emotion-happy-soft text-emotion-happy' },
} as const satisfies Record<XRayHighlight['tone'], { icon: string; mark: string; text: string; chip: string }>
