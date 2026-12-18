import { describe, expect, it } from 'vitest'
import { isBlockedEnding } from './blocked'

describe('isBlockedEnding', () => {
  it('ván chat: mọi kết cục thua là bị block, thắng hay đang chơi thì không', () => {
    expect(isBlockedEnding({ status: 'lost', score: 12 }, 'game')).toBe(true)
    expect(isBlockedEnding({ status: 'won', score: 100 }, 'game')).toBe(false)
    expect(isBlockedEnding({ status: 'playing', score: 0 }, 'game')).toBe(false)
  })

  it('phòng tập: câu quá đáng (INSTANT_BLOCK) hoặc điểm về 0 là bị block', () => {
    expect(isBlockedEnding({ status: 'lost', score: 25, reasonCodes: ['CONTEMPT', 'INSTANT_BLOCK'] }, 'rehearsal')).toBe(true)
    expect(isBlockedEnding({ status: 'lost', score: 0, reasonCodes: ['MINIMIZE'] }, 'rehearsal')).toBe(true)
  })

  it('phòng tập: hết kiên nhẫn chỉ là "chưa nguôi", tạm dừng vì an toàn cũng không phải block', () => {
    expect(isBlockedEnding({ status: 'lost', score: 35, reasonCodes: ['MINIMIZE'] }, 'rehearsal')).toBe(false)
    expect(isBlockedEnding({ status: 'halted_safety', score: 0 }, 'rehearsal')).toBe(false)
  })
})
