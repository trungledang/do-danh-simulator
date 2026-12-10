import { describe, expect, it } from 'vitest'
import type { Emotion } from '../../shared/contract'
import { EMOTIONS, emotionForScore } from './emotion'

const ALL: Emotion[] = ['furious', 'angry', 'sulky', 'softening', 'happy']

describe('emotion map', () => {
  it('có đủ 5 cảm xúc, mỗi cái có emoji, nhãn và class token', () => {
    for (const e of ALL) {
      expect(EMOTIONS[e].emoji).toBeTruthy()
      expect(EMOTIONS[e].label).toBeTruthy()
      expect(EMOTIONS[e].bg).toBe(`bg-emotion-${e}`)
      expect(EMOTIONS[e].soft).toBe(`bg-emotion-${e}-soft`)
      expect(EMOTIONS[e].text).toBe(`text-emotion-${e}`)
    }
  })

  it.each([
    [0, 'furious'],
    [19, 'furious'],
    [20, 'angry'],
    [39, 'angry'],
    [40, 'sulky'],
    [60, 'softening'],
    [79, 'softening'],
    [80, 'happy'],
    [100, 'happy'],
  ] as const)('emotionForScore(%i) = %s (chỉ dùng để tô màu thanh điểm)', (score, e) => {
    expect(emotionForScore(score)).toBe(e)
  })
})
