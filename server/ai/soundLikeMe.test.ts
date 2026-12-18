import { describe, expect, it } from 'vitest'
import { filterRewrites, sameText } from './soundLikeMe'

// Bộ lọc "nghe như mình" dùng chung cho /api/presend (W3) và Autopsy (W4).

const opts = { channel: 'chat' as const, lang: 'vi' as const, max: 1 }

describe('filterRewrites', () => {
  it('giữ tối đa max bản hợp lệ, đã trim; bỏ phần tử không phải chuỗi và bản trùng bản gốc', () => {
    expect(filterRewrites([3, '  Em xin lỗi anh  ', 'Em xin lỗi anh nhé', 'Anh ơi'], 'em xin lỗi', opts)).toEqual(['Em xin lỗi anh'])
    expect(filterRewrites(['EM   xin LỖI'], 'em xin lỗi', opts)).toEqual([])
    expect(filterRewrites(['a', 'b', 'c'], 'x', { ...opts, max: 2 })).toEqual(['a', 'b'])
  })

  it('đầu vào không phải mảng thì trả [], không throw', () => {
    expect(filterRewrites('Em xin lỗi', 'Em', opts)).toEqual([])
    expect(filterRewrites(null, 'Em', opts)).toEqual([])
  })

  it('bỏ bản dài quá 2 × bản gốc + 40 ký tự và bản có dấu hiệu khủng hoảng', () => {
    expect(filterRewrites(['y'.repeat(61)], 'x'.repeat(10), opts)).toEqual([])
    expect(filterRewrites(['y'.repeat(60)], 'x'.repeat(10), opts)).toEqual(['y'.repeat(60)])
    expect(filterRewrites(['em muốn tự tử'], 'em buồn quá', opts)).toEqual([])
  })

  it('sameText không phân biệt hoa thường, khoảng trắng, dạng Unicode (NFD/NFC)', () => {
    expect(sameText('Em xin lỗi', 'em  XIN lỗi'.normalize('NFD'))).toBe(true)
    expect(sameText('Em xin lỗi', 'Em xin lỗi nhé')).toBe(false)
  })
})
