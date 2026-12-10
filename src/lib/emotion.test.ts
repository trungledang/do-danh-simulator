import { describe, expect, it } from 'vitest'
import type { Emotion } from '../../shared/contract'
import { EMOTIONS } from './emotion'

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
})
