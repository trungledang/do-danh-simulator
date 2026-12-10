import { describe, expect, it } from 'vitest'
import { GAME } from './contract'
import { applyTurn, clampDelta, getStatus, parseHint } from './game'

describe('clampDelta', () => {
  it.each([
    [10, 10],
    [-30, -30],
    [31, 30],
    [999, 30],
    [-45, -30],
    [12.6, 13],
    [-7.4, -7],
    [Number.NaN, 0],
    [Infinity, 30],
  ])('clampDelta(%s) = %s', (input, expected) => {
    expect(clampDelta(input)).toBe(expected)
  })
})

describe('applyTurn', () => {
  it('cộng delta bình thường', () => expect(applyTurn(20, 15)).toBe(35))
  it('99 + 1 = 100', () => expect(applyTurn(99, 1)).toBe(100))
  it('kẹp trần 100', () => expect(applyTurn(90, 25)).toBe(100))
  it('5 - 30 kẹp sàn 0', () => expect(applyTurn(5, -30)).toBe(0))
  it('kẹp delta trước khi cộng', () => expect(applyTurn(20, 999)).toBe(50))
})

describe('getStatus', () => {
  it('đủ 100 là thắng, kể cả ở lượt cuối', () => {
    expect(getStatus(100, 3)).toBe('won')
    expect(getStatus(100, GAME.MAX_TURNS)).toBe('won')
  })
  it('về 0 là thua', () => expect(getStatus(0, 2)).toBe('lost'))
  it('hết lượt mà chưa đủ 100 là thua', () => expect(getStatus(99, GAME.MAX_TURNS)).toBe('lost'))
  it('lượt 9 vẫn đang chơi', () => expect(getStatus(50, GAME.MAX_TURNS - 1)).toBe('playing'))
})

describe('parseHint', () => {
  it('parse + trim', () => {
    expect(parseHint('{"suggestion":" Em xin lỗi ","why":" vì thật lòng "}')).toEqual({
      suggestion: 'Em xin lỗi',
      why: 'vì thật lòng',
    })
  })
  it('thiếu why vẫn dùng được', () => expect(parseHint('{"suggestion":"A"}')).toEqual({ suggestion: 'A', why: '' }))
  it.each(['', 'abc', '{"why":"x"}', '{"suggestion":"   "}'])('null với %j', (raw) => {
    expect(parseHint(raw)).toBeNull()
  })
})
