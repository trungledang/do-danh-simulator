// Đếm số lần trong một khoảng thời gian, giữ trong RAM (đủ cho một server; khởi động lại thì đếm lại từ đầu).
export interface RateLimiter {
  /** Ghi nhận một lần. Quá giới hạn thì isAllowed = false và lần đó không được tính thêm. */
  hit(key: string): { isAllowed: boolean; retryAfterSeconds: number }
  reset(key: string): void
}

export function createRateLimiter(opts: { max: number; windowMs: number; now?: () => number }): RateLimiter {
  const { max, windowMs, now = Date.now } = opts
  const hitsByKey = new Map<string, number[]>()
  let lastSweepAt = now()

  // Bỏ các khoá đã nguội để Map không phình mãi.
  function sweep(at: number) {
    if (at - lastSweepAt < windowMs) return
    lastSweepAt = at
    for (const [key, hits] of hitsByKey) if (hits[hits.length - 1] <= at - windowMs) hitsByKey.delete(key)
  }

  return {
    hit(key) {
      const at = now()
      sweep(at)
      const recent = (hitsByKey.get(key) ?? []).filter((t) => t > at - windowMs)
      const isAllowed = recent.length < max
      if (isAllowed) recent.push(at)
      hitsByKey.set(key, recent)
      return { isAllowed, retryAfterSeconds: isAllowed ? 0 : Math.ceil((recent[0] + windowMs - at) / 1000) }
    },
    reset: (key) => void hitsByKey.delete(key),
  }
}
