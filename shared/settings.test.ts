import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings } from './settings'

it.each([null, 'x', [], {}])('dữ liệu hỏng %j thì về mặc định', (v) => expect(parseSettings(v)).toEqual(DEFAULT_SETTINGS))

it('giữ trường đúng, sửa trường sai, bỏ trường lạ', () => {
  expect(parseSettings({ volume: 250, isSoundOn: false, textSize: 'khổng lồ', difficulty: 'hard', la: 1 })).toEqual({
    ...DEFAULT_SETTINGS,
    volume: 100,
    isSoundOn: false,
    difficulty: 'hard',
  })
})

describe('cài đặt v3.0 W4', () => {
  it('dữ liệu cũ thiếu trường W4 thì điền mặc định', () => {
    const s = parseSettings({ isSoundOn: false })
    expect(s).toMatchObject({ isSoundOn: false, theme: 'system', chatStyle: 'warm', uiLang: 'vi', defaultMode: 'ranked', localTtlHours: 24 })
  })
  it('giữ giá trị W4 hợp lệ, giá trị lạ về mặc định', () => {
    expect(parseSettings({ theme: 'dark', chatStyle: 'zalo', uiLang: 'en', defaultMode: 'unlimited', localTtlHours: 168 })).toMatchObject({
      theme: 'dark',
      chatStyle: 'zalo',
      uiLang: 'en',
      defaultMode: 'unlimited',
      localTtlHours: 168,
    })
    expect(parseSettings({ theme: 'neon', uiLang: 'fr', localTtlHours: 2, defaultMode: 'classic' })).toMatchObject({
      theme: 'system',
      uiLang: 'vi',
      localTtlHours: 24,
      defaultMode: 'ranked',
    })
  })
})
