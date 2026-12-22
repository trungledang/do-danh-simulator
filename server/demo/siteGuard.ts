import type { Llm } from '../llm'

// Bản dùng thử công khai (F79): mọi người dùng chung MỘT khoá AI miễn phí của chủ trang.
// Giới hạn theo IP và theo phiên đã có (rateLimiter, hạn mức ngày); SiteGuard thêm hai lớp cho CẢ TRANG:
// 1) ngân sách lượt gọi AI trong 24 giờ gần nhất (AI_DAILY_BUDGET), để đổi IP hay mở nhiều tab cũng không tiêu hết quota;
// 2) tạm nghỉ ngắn khi nhà cung cấp trả 429 (hết quota thật), để người sau nhận câu dễ hiểu thay vì "AI đang bận".
// Đếm trong RAM: đủ cho một server; khởi động lại thì đếm lại từ đầu.

export const SITE_DAY_MS = 24 * 60 * 60 * 1000
export const PROVIDER_COOLDOWN_MS = 60_000

export const SITE_BUDGET_TEXT = 'Bản dùng thử đã dùng hết lượt AI chung của hôm nay, quay lại sau nhé'
export const PROVIDER_QUOTA_TEXT = 'AI miễn phí của bản dùng thử đang tạm hết lượt, thử lại sau khoảng 1 phút nhé'

export interface SiteAdmission {
  isAllowed: boolean
  retryAfterSeconds: number
  /** câu tiếng Việt cho người dùng khi isAllowed = false */
  error: string
}

export interface SiteGuard {
  /** Ghi nhận một lần gọi AI cho cả trang. false thì lần đó không được tính. */
  admit(): SiteAdmission
  /** Trả lại một lượt (AI lỗi, người dùng không mất lượt). */
  refund(): void
  /** Bọc Llm để nhận ra lỗi hết quota (429) của nhà cung cấp. */
  wrap(llm: Llm): Llm
}

export interface SiteGuardOptions {
  /** số lần gọi AI tối đa trong 24 giờ; null = không giới hạn (mặc định khi chạy ở máy) */
  dailyBudget: number | null
  now?: () => number
  cooldownMs?: number
}

const isQuotaError = (err: unknown): boolean => {
  const { status, code } = (err ?? {}) as { status?: unknown; code?: unknown }
  return status === 429 || code === 429
}

export function createSiteGuard({ dailyBudget, now = Date.now, cooldownMs = PROVIDER_COOLDOWN_MS }: SiteGuardOptions): SiteGuard {
  let hits: number[] = []
  let coolUntil = 0
  const secondsUntil = (at: number, t: number) => Math.max(1, Math.ceil((t - at) / 1000))

  return {
    admit() {
      const at = now()
      if (coolUntil > at) return { isAllowed: false, retryAfterSeconds: secondsUntil(at, coolUntil), error: PROVIDER_QUOTA_TEXT }
      if (dailyBudget === null) return { isAllowed: true, retryAfterSeconds: 0, error: '' }
      hits = hits.filter((t) => t > at - SITE_DAY_MS)
      if (hits.length >= dailyBudget) {
        return { isAllowed: false, retryAfterSeconds: secondsUntil(at, (hits[0] ?? at) + SITE_DAY_MS), error: SITE_BUDGET_TEXT }
      }
      hits.push(at)
      return { isAllowed: true, retryAfterSeconds: 0, error: '' }
    },
    refund() {
      hits.pop()
    },
    wrap(llm) {
      return {
        async generateJson(req) {
          try {
            return await llm.generateJson(req)
          } catch (err) {
            if (isQuotaError(err)) {
              coolUntil = now() + cooldownMs
              console.warn('[demo] nhà cung cấp AI báo hết quota (429) -> tạm nghỉ', Math.round(cooldownMs / 1000), 'giây')
            }
            throw err
          }
        },
      }
    },
  }
}

/** AI_DAILY_BUDGET: số nguyên dương; trống hoặc sai = không giới hạn. */
export function readDailyBudget(v: string | undefined): number | null {
  if (v === undefined || v.trim() === '') return null
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}
