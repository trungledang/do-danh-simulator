import { describe, expect, it } from 'vitest'
import { REAL_PACING } from './pacing'

describe('REAL_PACING (issue #3)', () => {
  it('"Đã xem" 400ms', () => {
    expect(REAL_PACING.seenMs).toBe(400)
  })

  it('đang gõ tối thiểu = min(600 + độ dài * 25, 2500) ms', () => {
    expect(REAL_PACING.typingMs('')).toBe(600)
    expect(REAL_PACING.typingMs('a'.repeat(20))).toBe(1100)
    expect(REAL_PACING.typingMs('a'.repeat(76))).toBe(2500)
    expect(REAL_PACING.typingMs('a'.repeat(500))).toBe(2500)
  })
})
