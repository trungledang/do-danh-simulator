import { describe, expect, it } from 'vitest'
import { reasonTone } from './reasons'

describe('reasonTone', () => {
  it.each([
    ['✓ Nhận lỗi cụ thể', 'good'],
    ['~ Hứa hẹn chung chung', 'neutral'],
    ['✗ Viện cớ, đổ lỗi', 'bad'],
    ['💡 Chạm đúng điều người ta thầm mong!', 'wish'],
    ['  ✓ có khoảng trắng đầu', 'good'],
    ['không có ký hiệu', 'neutral'],
  ] as const)('%s → %s', (reason, tone) => {
    expect(reasonTone(reason)).toBe(tone)
  })
})
