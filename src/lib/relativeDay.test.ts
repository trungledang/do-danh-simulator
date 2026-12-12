import { expect, it } from 'vitest'
import { relativeDay } from './relativeDay'

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()

it('tính theo ngày trên lịch, không theo 24 giờ', () => {
  expect(relativeDay(at(13, 1), at(13, 23))).toBe('hôm nay')
  expect(relativeDay(at(12, 23), at(13, 1))).toBe('hôm qua')
  expect(relativeDay(at(6, 12), at(13, 1))).toBe('7 ngày trước')
  expect(relativeDay(at(1, 12), at(13, 1))).toBe('01/12/2026')
})
