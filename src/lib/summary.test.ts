import { describe, expect, it } from 'vitest'
import { guessedWish, resultShareText, titleForTurns, topReason } from './summary'

const all = [
  '✓ Nhận lỗi cụ thể',
  '✗ Viện cớ, đổ lỗi',
  '✓ Nhận lỗi cụ thể',
  '~ Hứa chung chung',
  '✗ Viện cớ, đổ lỗi',
  '✓ Bù đắp cụ thể',
  '✗ Viện cớ, đổ lỗi',
  ' ✓ Nhận lỗi cụ thể ',
]

describe('topReason', () => {
  it('lý do ✓ gặp nhiều nhất kèm số lần', () => {
    expect(topReason(all, 'good')).toEqual({ text: '✓ Nhận lỗi cụ thể', count: 3 })
  })
  it('lý do ✗ gặp nhiều nhất', () => {
    expect(topReason(all, 'bad')).toEqual({ text: '✗ Viện cớ, đổ lỗi', count: 3 })
  })
  it('không có thì null', () => {
    expect(topReason(['~ a'], 'good')).toBeNull()
    expect(topReason([], 'bad')).toBeNull()
  })
})

describe('guessedWish', () => {
  it('có reason 💡 thì true', () => {
    expect(guessedWish(['✓ a', '💡 Chạm đúng điều người ta thầm mong!'])).toBe(true)
    expect(guessedWish(['✓ a'])).toBe(false)
  })
})

describe('titleForTurns (issue #4)', () => {
  it.each([
    [1, 'Thánh dỗ 👑'],
    [4, 'Thánh dỗ 👑'],
    [5, 'Dỗ có nghề'],
    [7, 'Dỗ có nghề'],
    [8, 'Suýt toang 😮‍💨'],
    [10, 'Suýt toang 😮‍💨'],
  ])('%i lượt → %s', (n, t) => expect(titleForTurns(n)).toBe(t))
})

describe('resultShareText', () => {
  it('thắng: có danh hiệu, tên nhân vật, số lượt', () => {
    const t = resultShareText({ status: 'won', partnerName: 'Mẹ', turnsUsed: 4, score: 100 })
    expect(t).toContain('Thánh dỗ 👑')
    expect(t).toContain('Mẹ')
    expect(t).toContain('4 lượt')
  })
  it('thua: có tên nhân vật, số lượt, điểm', () => {
    const t = resultShareText({ status: 'lost', partnerName: 'Linh', turnsUsed: 10, score: 40 })
    expect(t).toContain('Linh')
    expect(t).toContain('10 lượt')
    expect(t).toContain('40/100')
  })
})
