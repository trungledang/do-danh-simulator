import { describe, expect, it } from 'vitest'
import { LEGACY_REASON_TEXT_VI } from '../../shared/game'
import { REASON_CODE_TONE, REASON_CODES } from '../../shared/reasonCodes'
import { displayReasons } from '../lib/reasons'
import { en } from './en'
import { getDictionary, reasonLabel } from './index'
import { vi } from './vi'

const PREFIX = { good: '✓', neutral: '~', bad: '✗', wish: '💡', safety: '🆘' } as const

describe('từ điển giao diện VI/EN', () => {
  it('nhãn tiếng Việt của 15 mã đã phát hành trùng y chữ v2 (chip cũ không đổi)', () => {
    for (const [code, text] of Object.entries(LEGACY_REASON_TEXT_VI)) {
      expect(vi.reasons[code as keyof typeof vi.reasons]).toBe(text)
    }
  })

  it.each([
    ['vi', vi],
    ['en', en],
  ] as const)('%s có nhãn cho mọi mã, ký hiệu đầu khớp loại cộng/trừ', (_, dict) => {
    expect(Object.keys(dict.reasons).sort()).toEqual([...REASON_CODES].sort())
    for (const code of REASON_CODES) {
      const label = dict.reasons[code]
      expect(label.startsWith(`${PREFIX[REASON_CODE_TONE[code]]} `)).toBe(true)
      expect(label.length).toBeLessThanOrEqual(56) // chừa chỗ cho chip ở màn 360px
    }
  })

  it('tiếng Anh không đòi "dạ/ạ" và không lẫn chữ tiếng Việt', () => {
    const text = JSON.stringify(en)
    expect(text).not.toMatch(/[ăâđêôơưạảấầậẩẫếềệểễịỉọỏốồộổỗớờợởỡụủứừựửữ]/i)
  })

  it('respect đổi nghĩa theo ngôn ngữ cuộc nhắn: tiếng Việt là xưng hô, tiếng Anh là giọng điệu', () => {
    expect(reasonLabel('RESPECT_HIGH', { uiLang: 'vi', chatLang: 'vi' })).toBe('✓ Xưng hô lễ phép')
    expect(reasonLabel('RESPECT_HIGH', { uiLang: 'vi', chatLang: 'en' })).toBe('✓ Giọng điệu tôn trọng')
    expect(reasonLabel('DISRESPECT', { uiLang: 'en', chatLang: 'en' })).toBe('✗ Dismissive tone')
    expect(reasonLabel('EXCUSE', { uiLang: 'en', chatLang: 'vi' })).toBe(getDictionary('en').reasons.EXCUSE)
  })
})

describe('displayReasons', () => {
  const vn = { uiLang: 'vi', chatLang: 'vi' } as const

  it('có mã thì dùng từ điển', () => {
    expect(displayReasons({ reasons: ['cũ'], reasonCodes: ['EXCUSE'] }, { uiLang: 'en', chatLang: 'en' })).toEqual(['✗ Making excuses'])
  })

  it('ván lưu trước v3.0 (không có mã) dùng chuỗi của server', () => {
    expect(displayReasons({ reasons: ['✓ Nhận lỗi cụ thể'] }, vn)).toEqual(['✓ Nhận lỗi cụ thể'])
  })

  it('server mới hơn gửi mã FE chưa biết: giữ chuỗi của server, không hiện nhãn trống', () => {
    expect(displayReasons({ reasons: ['✗ Mới'], reasonCodes: ['EXCUSE', 'MA_MOI'] }, vn)).toEqual(['✗ Mới'])
  })

  it('tin nhân vật không có lý do thì vẫn không có', () => {
    expect(displayReasons({}, vn)).toBeUndefined()
  })
})
