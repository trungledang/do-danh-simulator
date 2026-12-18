import { describe, expect, it } from 'vitest'
import type { PlaybookCardText } from './contract'
import { findPlaybookCard, PLAYBOOK, PLAYBOOK_LIMITS, PLAYBOOK_PRINCIPLES } from './playbook'
import { SCENARIOS } from './scenarios'
import { SCENARIOS_EN } from './scenarios.en'

const VIETNAMESE = /[ăâđêôơưàáạảãấầậẩẫắằặẳẵèéẹẻẽếềệểễìíịỉĩòóọỏõốồộổỗớờợởỡùúụủũứừựửữỳýỵỷỹ]/i

describe('thẻ chiêu 30 giây (shared/playbook.ts)', () => {
  it('có 8–10 thẻ, id không trùng', () => {
    expect(PLAYBOOK.length).toBeGreaterThanOrEqual(8)
    expect(PLAYBOOK.length).toBeLessThanOrEqual(10)
    expect(new Set(PLAYBOOK.map((c) => c.id)).size).toBe(PLAYBOOK.length)
  })

  it('phủ đủ sáu nguyên lý tâm lý và cả hai mục tiêu', () => {
    expect(new Set(PLAYBOOK.map((c) => c.principle))).toEqual(new Set(PLAYBOOK_PRINCIPLES))
    expect(new Set(PLAYBOOK.map((c) => c.goalType))).toEqual(new Set(['apology', 'difficult_talk']))
  })

  it('mỗi thẻ trỏ tới một kịch bản có sẵn, ở cả bản Việt lẫn bản Anh', () => {
    const vi = new Set(SCENARIOS.map((s) => s.id))
    const en = new Set(SCENARIOS_EN.map((s) => s.id))
    for (const card of PLAYBOOK) {
      expect(vi.has(card.scenarioId), card.id).toBe(true)
      expect(en.has(card.scenarioId), card.id).toBe(true)
    }
  })

  it.each(['vi', 'en'] as const)('bản %s: đủ chữ và trong giới hạn độ dài', (lang) => {
    for (const card of PLAYBOOK) {
      const t: PlaybookCardText = card[lang]
      for (const key of ['title', 'bad', 'good', 'mechanism'] as const) {
        expect(t[key].trim().length, `${card.id}.${lang}.${key}`).toBeGreaterThan(0)
        expect(t[key].length, `${card.id}.${lang}.${key}`).toBeLessThanOrEqual(PLAYBOOK_LIMITS[key])
      }
    }
  })

  it('bản tiếng Anh viết riêng: không lẫn chữ tiếng Việt, không chép y bản Việt', () => {
    for (const card of PLAYBOOK) {
      expect(JSON.stringify(card.en), card.id).not.toMatch(VIETNAMESE)
      expect(card.en.good).not.toBe(card.vi.good)
    }
  })

  it('bản tiếng Việt có dấu (không phải chữ không dấu)', () => {
    for (const card of PLAYBOOK) expect(card.vi.mechanism, card.id).toMatch(VIETNAMESE)
  })

  it('findPlaybookCard tìm theo id, id lạ thì undefined', () => {
    expect(findPlaybookCard(PLAYBOOK[0].id)).toBe(PLAYBOOK[0])
    expect(findPlaybookCard('khong-co')).toBeUndefined()
  })
})
