import { expect, it } from 'vitest'
import { createRateLimiter } from './rateLimiter'

it('cho tối đa max lần, báo còn phải chờ bao lâu, hết hạn thì cho lại', () => {
  let at = 1_000
  const limiter = createRateLimiter({ max: 2, windowMs: 10_000, now: () => at })
  expect(limiter.hit('a').isAllowed).toBe(true)
  at += 4_000
  expect(limiter.hit('a').isAllowed).toBe(true)
  expect(limiter.hit('a')).toEqual({ isAllowed: false, retryAfterSeconds: 6 })
  expect(limiter.hit('b').isAllowed).toBe(true) // khoá khác không bị vạ lây
  at += 6_000
  expect(limiter.hit('a').isAllowed).toBe(true)
})

it('lần bị chặn không kéo dài thời gian khoá; reset thì mở ngay', () => {
  let at = 0
  const limiter = createRateLimiter({ max: 1, windowMs: 1_000, now: () => at })
  limiter.hit('a')
  at = 900
  expect(limiter.hit('a').isAllowed).toBe(false)
  at = 1_000
  expect(limiter.hit('a').isAllowed).toBe(true)
  limiter.reset('a')
  expect(limiter.hit('a').isAllowed).toBe(true)
})
