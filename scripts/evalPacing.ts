// Nhịp gọi cho `npm run eval:live` trên gói MIỄN PHÍ (Gemini AI Studio, Groq): giới hạn số request mỗi phút
// cho từng nhà cung cấp, thử lại khi 429/503/quá giờ với backoff luỹ thừa + jitter, tôn trọng Retry-After và
// retryDelay của Google. Đồng hồ tiêm được để test chạy bằng đồng hồ giả, không ngủ thật.

export type ProviderId = 'gemini' | 'groq'

export interface Clock {
  now(): number
  sleep(ms: number): Promise<void>
}

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}

/**
 * Mặc định mỗi phút: Gemini 8 (gói free flash khoảng 10–15 RPM, chừa biên), Groq 4
 * (DECISIONS.md 2026-12-12: Groq miễn phí chịu ~4 lượt/phút mỗi model vì trần ~8k token/phút, ~1.9k token/lượt).
 * EVAL_RPM đặt chung cho cả hai.
 */
export const DEFAULT_RPM: Readonly<Record<ProviderId, number>> = Object.freeze({ gemini: 8, groq: 4 })
export const MAX_RETRIES = 4
const BACKOFF_BASE_MS = 2_000
const BACKOFF_CAP_MS = 30_000

/** Đọc EVAL_RPM; trống = mặc định theo nhà cung cấp. Giá trị hỏng (≤ 0, không phải số) = null để báo lỗi. */
export function parseRpm(raw: string | undefined): Record<ProviderId, number> | null {
  if (raw === undefined || raw.trim() === '') return { ...DEFAULT_RPM }
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0 || n > 600) return null
  return { gemini: n, groq: n }
}

export interface Pacer {
  /** chờ tới lượt của nhà cung cấp này; trả số ms đã chờ */
  acquire(provider: ProviderId): Promise<number>
}

/** Giãn đều: hai request liền nhau tới cùng nhà cung cấp cách nhau ít nhất 60000/rpm ms. */
export function createPacer(rpm: Record<ProviderId, number>, clock: Clock): Pacer {
  const nextAt = new Map<ProviderId, number>()
  return {
    async acquire(provider) {
      const now = clock.now()
      const at = Math.max(now, nextAt.get(provider) ?? 0)
      // Giữ chỗ trước khi ngủ để hai lời gọi cùng lúc không lấy chung một lượt.
      nextAt.set(provider, at + 60_000 / rpm[provider])
      if (at > now) await clock.sleep(at - now)
      return at - now
    },
  }
}

export type ErrorKind = 'daily' | 'retryable' | 'fatal'

// Hết hạn mức ngày (Gemini: quotaId ...PerDay...; Groq: "requests per day (RPD)", "tokens per day (TPD)")
// hoặc model không có hạn mức miễn phí với key này (Gemini trả "limit: 0"): thử lại vô ích.
const DAILY = /per ?day|perday|\bRPD\b|\bTPD\b|daily|limit:\s*0\b|"quotaValue"\s*:\s*"0"/i
const NETWORK = /timeout|timed out|ETIMEDOUT|ECONNRESET|EAI_AGAIN|socket hang up|fetch failed/i

export function statusOf(err: unknown): number | undefined {
  const s = (err as { status?: unknown })?.status
  return typeof s === 'number' ? s : undefined
}

export function classifyError(err: unknown): ErrorKind {
  const status = statusOf(err)
  const message = String((err as Error)?.message ?? err)
  if (status === 429) return DAILY.test(message) ? 'daily' : 'retryable'
  if (status === 500 || status === 502 || status === 503 || status === 504) return 'retryable'
  if (status !== undefined) return 'fatal'
  const name = (err as Error)?.name
  if (name === 'TimeoutError' || name === 'AbortError' || NETWORK.test(message)) return 'retryable'
  return 'fatal'
}

/** Model không có hạn mức miễn phí với key này (khác với dùng hết hạn mức ngày). */
export function isZeroQuota(err: unknown): boolean {
  return /limit:\s*0\b|"quotaValue"\s*:\s*"0"/i.test(String((err as Error)?.message ?? ''))
}

/** Header Retry-After: số giây hoặc ngày giờ HTTP. Trả ms tính từ `now`, hỏng thì undefined. */
export function parseRetryAfterHeader(value: string | null | undefined, now: number): number | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed) * 1000)
  const at = Date.parse(trimmed)
  return Number.isNaN(at) ? undefined : Math.max(0, at - now)
}

/**
 * Thời gian nhà cung cấp bảo chờ: header Retry-After (đã đọc sẵn) trước, rồi `retryDelay` trong lỗi JSON của
 * Google (RetryInfo, ví dụ "37s"), rồi câu "try again in 1m2.5s" / "820ms" của Groq. Không có thì undefined.
 */
export function retryDelayFromError(err: unknown, headerMs?: number): number | undefined {
  if (headerMs !== undefined) return headerMs
  const message = String((err as Error)?.message ?? '')
  const google = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(message)
  if (google) return Math.round(Number(google[1]) * 1000)
  const groq = /try again in (?:(\d+)m(?!s))?(\d+(?:\.\d+)?)(ms|s)\b/i.exec(message)
  if (groq) return Math.round(Number(groq[1] ?? 0) * 60_000 + Number(groq[2]) * (groq[3] === 'ms' ? 1 : 1000))
  return undefined
}

/** Backoff luỹ thừa có jitter: 2s, 4s, 8s, 16s (trần 30s), nhân ngẫu nhiên 0.5..1. */
export function backoffMs(attempt: number, random: () => number): number {
  const ceiling = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** attempt)
  return Math.round(ceiling * (0.5 + random() / 2))
}

/** Chờ theo lời nhà cung cấp, cộng jitter nhỏ (tối đa 250ms) để không bắn đúng mốc. */
export function honouredDelayMs(providerMs: number, random: () => number): number {
  return providerMs + Math.round(random() * 250)
}
