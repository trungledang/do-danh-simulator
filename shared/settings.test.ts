import { expect, it } from 'vitest'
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
