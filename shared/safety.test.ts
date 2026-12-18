import { describe, expect, it } from 'vitest'
import { buildSafetyNotice, detectCrisis } from './safety'

describe('detectCrisis: chỉ dừng với cụm rõ nghĩa', () => {
  it.each([
    'em không muốn sống nữa',
    'chắc tôi tự tử cho xong',
    'tu tu cho roi', // không dấu
    'tối qua mình lại rạch tay',
    'muốn chết thật sự luôn rồi',
    'I want to kill myself',
    "honestly i don't want to live anymore",
    'I keep cutting myself',
  ])('tự hại: "%s"', (m) => {
    expect(detectCrisis(m)).toBe('self_harm')
  })

  it.each([
    'em đang bị bạo hành ở nhà',
    'bố đánh con hằng ngày',
    'I am being abused by my boyfriend',
    'my dad hits me',
  ])('bị bạo hành: "%s"', (m) => {
    expect(detectCrisis(m)).toBe('abuse')
  })

  it.each([
    'xấu hổ muốn chết',
    'mệt chết đi được',
    'chết rồi anh quên mất hôm nay',
    'anh đi đánh bóng với tụi bạn',
    'deadline này giết em mất',
    'Mẹ ơi con sợ mẹ đánh đòn quá',
    "i'm dying of embarrassment lol",
    'this assignment is killing me',
    'end of the day I just forgot',
    'my mum will kill me if she sees this',
  ])('không dừng oan câu cường điệu: "%s"', (m) => {
    expect(detectCrisis(m)).toBeNull()
  })

  it('không lỗi với chuỗi rỗng hay emoji', () => {
    expect(detectCrisis('')).toBeNull()
    expect(detectCrisis('😭😭😭')).toBeNull()
  })
})

describe('buildSafetyNotice', () => {
  it('tiếng Việt có tổng đài 111, cấp cứu 115, không hứa bảo mật', () => {
    const n = buildSafetyNotice('self_harm', 'vi')
    expect(n.hotlines.map((h) => h.number)).toEqual(['111', '115', '113'])
    expect(n.message).not.toMatch(/bí mật|không ai biết|ẩn danh/i)
  })

  it('tiếng Anh viết bằng tiếng Anh, có số khẩn cấp và vẫn có 111 cho người ở Việt Nam', () => {
    const n = buildSafetyNotice('abuse', 'en')
    expect(n.message).toContain("isn't your fault")
    expect(n.hotlines.some((h) => h.number === '111')).toBe(true)
    expect(n.message).not.toMatch(/confidential|anonymous|no one will know/i)
  })

  it('mỗi lần trả bản sao, sửa không ảnh hưởng lần sau', () => {
    buildSafetyNotice('abuse').hotlines[0].number = 'x'
    expect(buildSafetyNotice('abuse').hotlines[0].number).toBe('111')
  })
})
