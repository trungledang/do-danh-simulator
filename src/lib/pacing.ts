// Nhịp hội thoại cho "giống người thật" (issue #3): Groq trả lời ~0.8s, nhanh tới mức thấy giả.
export interface Pacing {
  /** "Đã xem" hiện bao lâu trước khi tới "đang gõ…" */
  seenMs: number
  /** "đang gõ…" hiện tối thiểu bao lâu, tính theo câu trả lời */
  typingMs: (reply: string) => number
  /** W4: bị block thì khung nhập khoá hiện bao lâu trước màn kết quả; không có = sang ngay */
  blockedMs?: number
}

export const REAL_PACING: Pacing = {
  seenMs: 400,
  typingMs: (reply) => Math.min(600 + reply.length * 25, 2500),
  blockedMs: 2500,
}

/** "Nhanh": vẫn thấy có người trả lời, nhưng không phải chờ thêm */
export const FAST_PACING: Pacing = { seenMs: 100, typingMs: () => 0, blockedMs: 1200 }

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)))
