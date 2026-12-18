import { describe, expect, it } from 'vitest'
import type { ImportResponse } from '../../shared/contract'
import { emptyDossier } from './dossierForm'
import { applyEdits, buildImportStart, editsOf, feelingPhrase, swapSpeakers } from './importSeed'

// Đúng dữ liệu backend mock trả cho mọi ảnh (LLM_MODE=mock)
const mock: ImportResponse = {
  partnerName: 'Lan',
  partnerFeeling: 'đang dỗi',
  reason: 'bạn trả lời tin nhắn quá muộn',
  subtext: 'Lan không giận chuyện bận, Lan muốn biết mình vẫn được ưu tiên.',
  messages: [
    { speaker: 'partner', text: 'Sao giờ mới trả lời?' },
    { speaker: 'user', text: 'Xin lỗi, hôm nay mình bận quá' },
    { speaker: 'partner', text: 'Lúc nào cũng bận.' },
  ],
  draft: { ...emptyDossier(), name: 'Lan', description: 'Người yêu.' },
  chatLang: 'vi',
  source: 'mock',
}

describe('importSeed', () => {
  it('opening là tin cuối của đối phương, seed là các tin trước nó', () => {
    expect(buildImportStart(mock.messages, mock.draft)).toEqual({
      character: mock.draft,
      seed: [
        { role: 'partner', text: 'Sao giờ mới trả lời?' },
        { role: 'user', text: 'Xin lỗi, hôm nay mình bận quá' },
      ],
      opening: 'Lúc nào cũng bận.',
    })
  })

  it('đổi vai đảo từng tin, nên opening và seed đổi theo', () => {
    const swapped = swapSpeakers(mock.messages)
    expect(swapped.map((m) => m.speaker)).toEqual(['user', 'partner', 'user'])
    expect(buildImportStart(swapped, mock.draft)).toEqual({
      character: mock.draft,
      seed: [{ role: 'user', text: 'Sao giờ mới trả lời?' }],
      opening: 'Xin lỗi, hôm nay mình bận quá',
    })
    expect(swapSpeakers(swapped)).toEqual(mock.messages)
  })

  it('không có tin của đối phương: không gửi opening; seed tối đa 12 tin, mỗi tin 300 ký tự', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ speaker: 'user' as const, text: `${i}`.padEnd(400, 'x') }))
    const start = buildImportStart(many, mock.draft)
    expect(start.opening).toBeUndefined()
    expect(start.seed).toHaveLength(12)
    expect(start.seed?.[0].text).toHaveLength(300)
    expect(start.seed?.[0].text.startsWith('3')).toBe(true) // giữ 12 tin gần nhất
  })

  it('chỉ có một tin của đối phương: không có seed', () => {
    expect(buildImportStart([{ speaker: 'partner', text: 'Alo?' }], mock.draft)).toEqual({ character: mock.draft, opening: 'Alo?' })
  })

  it('cảm xúc "đang dỗi" không bị lặp chữ "đang"', () => {
    expect(feelingPhrase('đang dỗi')).toBe('dỗi')
    expect(feelingPhrase('giận')).toBe('giận')
    expect(feelingPhrase('  ')).toBe('buồn')
  })

  it('sửa nhanh tên, lý do, cảm xúc thì nhân vật gửi đi đổi theo', () => {
    expect(applyEdits(mock, editsOf(mock))).toEqual({ ...mock.draft, defaultReason: 'bạn trả lời tin nhắn quá muộn' }) // lý do AI đọc được vào nhân vật
    const edited = applyEdits(mock, { name: 'Bé Lan', feeling: 'thất vọng', reason: 'mình quên hẹn' })
    expect(edited).toMatchObject({ name: 'Bé Lan', defaultReason: 'mình quên hẹn', description: 'Đang thất vọng. Người yêu.' })
    expect(applyEdits(mock, { name: '  ', feeling: '', reason: '' }).name).toBe('Lan')
  })
})
