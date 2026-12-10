import { describe, expect, it } from 'vitest'
import { GAME } from './contract'
import { applyTurn, clampDelta, getStatus, parseAiTurn, parseHint } from './game'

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

describe('parseAiTurn', () => {
  it('parse JSON hợp lệ', () => {
    expect(parseAiTurn('{"reply":"Hừ","delta":12,"emotion":"sulky"}')).toEqual({
      reply: 'Hừ',
      delta: 12,
      emotion: 'sulky',
    })
  })
  it('chấp nhận JSON trong ```json fence', () => {
    const raw = '```json\n{"reply":"Ừ","delta":5,"emotion":"softening"}\n```'
    expect(parseAiTurn(raw)?.emotion).toBe('softening')
  })
  it('trim reply', () => {
    expect(parseAiTurn('{"reply":"  Ừ  ","delta":0,"emotion":"angry"}')?.reply).toBe('Ừ')
  })
  it('kẹp delta và chấp nhận delta dạng chuỗi số', () => {
    expect(parseAiTurn('{"reply":"A","delta":999,"emotion":"happy"}')?.delta).toBe(30)
    expect(parseAiTurn('{"reply":"A","delta":"-12","emotion":"happy"}')?.delta).toBe(-12)
  })
  it('delta không phải số -> 0', () => {
    expect(parseAiTurn('{"reply":"A","delta":"nhiều","emotion":"happy"}')?.delta).toBe(0)
  })
  it('emotion lạ -> angry', () => {
    expect(parseAiTurn('{"reply":"A","delta":1,"emotion":"confused"}')?.emotion).toBe('angry')
  })
  it.each([
    ['chuỗi rỗng', ''],
    ['không phải JSON', 'xin lỗi tôi không hiểu'],
    ['reply chỉ có khoảng trắng', '{"reply":"   ","delta":1,"emotion":"happy"}'],
    ['thiếu reply', '{"delta":1,"emotion":"happy"}'],
    ['JSON là mảng', '[1,2]'],
    ['JSON là null', 'null'],
  ])('trả null khi %s', (_name, raw) => {
    expect(parseAiTurn(raw)).toBeNull()
  })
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
