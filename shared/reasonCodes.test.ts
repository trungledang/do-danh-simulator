import { describe, expect, it } from 'vitest'
import { isReasonCode, parseReasonCodes, REASON_CODE_TONE, REASON_CODES } from './reasonCodes'

describe('ReasonCode: danh sách bất biến', () => {
  it('không trùng mã, mã viết HOA_GẠCH_DƯỚI', () => {
    expect(new Set(REASON_CODES).size).toBe(REASON_CODES.length)
    for (const c of REASON_CODES) expect(c).toMatch(/^[A-Z]+(_[A-Z]+)*$/)
  })
  it('mọi mã đều có tông (cộng, trừ, trung tính…), không thừa mã lạ', () => {
    expect(Object.keys(REASON_CODE_TONE).sort()).toEqual([...REASON_CODES].sort())
    expect(Object.isFrozen(REASON_CODE_TONE)).toBe(true)
  })
  it('các mã đã phát hành ở W0 giữ nguyên vị trí đầu danh sách (chỉ được thêm vào cuối)', () => {
    expect(REASON_CODES.slice(0, 15)).toEqual([
      'SECRET_WISH_HIT', 'RESPONSIBILITY_HIGH', 'RESPONSIBILITY_PARTIAL', 'EMPATHY_HIGH', 'EMPATHY_PARTIAL', 'REPAIR_HIGH',
      'REPAIR_PARTIAL', 'RESPECT_HIGH', 'DISRESPECT', 'EXCUSE', 'MINIMIZE', 'CONTEMPT', 'REPEAT', 'TRIGGER', 'INSTANT_BLOCK',
    ])
  })
  it('parseReasonCodes: giữ mã hợp lệ, bỏ mã lạ và kiểu sai, không throw', () => {
    expect(parseReasonCodes(['EXCUSE', 'HACKED', 3, null, 'ROBOTIC_TONE'])).toEqual(['EXCUSE', 'ROBOTIC_TONE'])
    expect(parseReasonCodes('EXCUSE')).toEqual([])
    expect(parseReasonCodes(undefined)).toEqual([])
    expect(isReasonCode('excuse')).toBe(false)
  })
})
