import { describe, expect, it } from 'vitest'
import {
  backoffMs,
  classifyError,
  createPacer,
  DEFAULT_RPM,
  honouredDelayMs,
  isZeroQuota,
  parseRetryAfterHeader,
  parseRpm,
  retryDelayFromError,
  type Clock,
} from './evalPacing'

// Nhịp gọi gói miễn phí của eval:live: giãn đều theo nhà cung cấp, phân loại lỗi, đọc thời gian chờ nhà cung cấp gửi.

/** Đồng hồ giả: sleep chỉ cộng giờ, ghi lại từng lần ngủ. */
function fakeClock(start = 0): Clock & { sleeps: number[] } {
  let t = start
  const sleeps: number[] = []
  return {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms)
      t += ms
    },
    sleeps,
  }
}

const err = (status: number | undefined, message = '', name?: string) => Object.assign(new Error(message), status === undefined ? {} : { status }, name ? { name } : {})

describe('bộ giới hạn request mỗi phút', () => {
  it('8 request/phút: ba request liền nhau cách nhau đúng 7.5 giây, request đầu không chờ', async () => {
    const clock = fakeClock(1_000)
    const pacer = createPacer({ gemini: 8, groq: 4 }, clock)
    const at: number[] = []
    for (let i = 0; i < 3; i++) {
      await pacer.acquire('gemini')
      at.push(clock.now())
    }
    expect(at).toEqual([1_000, 8_500, 16_000])
    expect(clock.sleeps).toEqual([7_500, 7_500])
  })

  it('mỗi nhà cung cấp một nhịp riêng: Groq 4/phút cách 15 giây, không phải chờ lượt của Gemini', async () => {
    const clock = fakeClock()
    const pacer = createPacer({ gemini: 8, groq: 4 }, clock)
    expect(await pacer.acquire('groq')).toBe(0)
    expect(await pacer.acquire('gemini')).toBe(0)
    expect(await pacer.acquire('groq')).toBe(15_000)
  })

  it('đã qua đủ khoảng cách (ca chạy chậm) thì không chờ thêm', async () => {
    const clock = fakeClock()
    const pacer = createPacer({ gemini: 6, groq: 6 }, clock)
    await pacer.acquire('gemini')
    await clock.sleep(30_000)
    expect(await pacer.acquire('gemini')).toBe(0)
  })

  it('hai lời gọi cùng lúc không lấy chung một lượt', async () => {
    const clock = fakeClock()
    const pacer = createPacer({ gemini: 6, groq: 6 }, clock)
    const waits = await Promise.all([pacer.acquire('gemini'), pacer.acquire('gemini')])
    expect(waits).toEqual([0, 10_000])
  })

  it('EVAL_RPM: trống = Gemini 8, Groq 4; số dương đặt chung; giá trị hỏng → null để báo lỗi', () => {
    expect(parseRpm(undefined)).toEqual(DEFAULT_RPM)
    expect(parseRpm(' ')).toEqual({ gemini: 8, groq: 4 })
    expect(parseRpm('5')).toEqual({ gemini: 5, groq: 5 })
    for (const bad of ['0', '-3', 'nhanh', '10000']) expect(parseRpm(bad)).toBeNull()
  })
})

describe('phân loại lỗi nhà cung cấp', () => {
  it('429 theo phút, 5xx, hết giờ, rớt mạng → thử lại; 400/401 → không thử lại', () => {
    expect(classifyError(err(429, 'Rate limit reached ... tokens per minute (TPM)'))).toBe('retryable')
    for (const s of [500, 502, 503, 504]) expect(classifyError(err(s))).toBe('retryable')
    expect(classifyError(err(undefined, 'The operation was aborted due to timeout', 'TimeoutError'))).toBe('retryable')
    expect(classifyError(err(undefined, 'fetch failed'))).toBe('retryable')
    expect(classifyError(err(400, 'json_validate_failed'))).toBe('fatal')
    expect(classifyError(err(401, 'invalid api key'))).toBe('fatal')
    expect(classifyError(new Error('JSON hỏng'))).toBe('fatal')
  })

  it('hết hạn mức ngày (Gemini PerDay, Groq RPD/TPD) hoặc hạn mức 0 → "daily", thử lại vô ích', () => {
    expect(classifyError(err(429, '{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}'))).toBe('daily')
    expect(classifyError(err(429, 'groq 429: Rate limit reached on requests per day (RPD): Limit 1000'))).toBe('daily')
    expect(classifyError(err(429, 'on tokens per day (TPD)'))).toBe('daily')
    const zero = err(429, 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: x')
    expect(classifyError(zero)).toBe('daily')
    expect(isZeroQuota(zero)).toBe(true)
    expect(isZeroQuota(err(429, 'limit: 10'))).toBe(false)
  })
})

describe('thời gian nhà cung cấp bảo chờ', () => {
  it('Retry-After: số giây hoặc ngày giờ HTTP; hỏng hay thiếu → undefined', () => {
    expect(parseRetryAfterHeader('12', 0)).toBe(12_000)
    expect(parseRetryAfterHeader('1.5', 0)).toBe(1_500)
    const now = Date.parse('2026-12-19T08:00:00Z')
    expect(parseRetryAfterHeader('Sat, 19 Dec 2026 08:00:30 GMT', now)).toBe(30_000)
    expect(parseRetryAfterHeader('không phải giờ', 0)).toBeUndefined()
    expect(parseRetryAfterHeader(null, 0)).toBeUndefined()
  })

  it('đọc retryDelay của Google và câu "try again in" của Groq; header đi trước mọi thứ', () => {
    const google = err(429, '{"error":{"details":[{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"37s"}]}}')
    expect(retryDelayFromError(google)).toBe(37_000)
    expect(retryDelayFromError(google, 5_000)).toBe(5_000)
    expect(retryDelayFromError(err(429, 'Please try again in 1m2.5s. Visit'))).toBe(62_500)
    expect(retryDelayFromError(err(429, 'Please try again in 820ms. Need more'))).toBe(820)
    expect(retryDelayFromError(err(429, 'try again in 2m0s'))).toBe(120_000)
    expect(retryDelayFromError(err(503, 'overloaded'))).toBeUndefined()
  })

  it('backoff luỹ thừa có jitter 0.5..1 và trần 30 giây; chờ theo nhà cung cấp chỉ cộng jitter tối đa 250ms', () => {
    expect(backoffMs(0, () => 0)).toBe(1_000)
    expect(backoffMs(0, () => 1)).toBe(2_000)
    expect(backoffMs(3, () => 1)).toBe(16_000)
    expect(backoffMs(10, () => 1)).toBe(30_000)
    expect(honouredDelayMs(7_000, () => 0)).toBe(7_000)
    expect(honouredDelayMs(7_000, () => 1)).toBe(7_250)
  })
})
