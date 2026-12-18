import { describe, expect, it } from 'vitest'
import { NOTE_LIMITS, type AutopsyTurn } from '../../shared/contract'
import { PLAYBOOK } from '../../shared/playbook'
import { parseTags, playbookPinNote, rewriteNote } from './labNotes'

const turn: AutopsyTurn & { rewrite: string } = {
  index: 0,
  text: 'thôi mà',
  verdict: 'bad',
  principle: 'gottman',
  why: 'Coi nhẹ chuyện.',
  rewrite: 'Anh xin lỗi vì đã coi nhẹ chuyện của em.',
  reasonCodes: ['MINIMIZE'],
}

describe('labNotes', () => {
  it('ghim thẻ chiêu: kind playbook_pin, có câu sai, câu đỉnh, cơ chế, nhãn là nguyên lý', () => {
    const card = PLAYBOOK[0]
    const note = playbookPinNote(card, 'en')
    expect(note).toMatchObject({ kind: 'playbook_pin', title: card.en.title, tags: [card.principle], dossierId: null })
    expect(note.content).toContain(card.en.bad)
    expect(note.content).toContain(card.en.good)
    expect(note.content.length).toBeLessThanOrEqual(NOTE_LIMITS.content)
  })

  it('lưu câu viết lại: kind phrase, tiêu đề là nguyên lý, gắn hồ sơ khi có', () => {
    expect(rewriteNote(turn, 'Bốn kỵ sĩ (Gottman)', 'd1')).toEqual({
      kind: 'phrase',
      title: 'Bốn kỵ sĩ (Gottman)',
      content: turn.rewrite,
      tags: ['gottman'],
      dossierId: 'd1',
    })
  })

  it('không có nhãn nguyên lý thì lấy vài chữ đầu; chữ dài bị cắt theo NOTE_LIMITS', () => {
    const long = { ...turn, rewrite: 'chữ '.repeat(300).trim() }
    const note = rewriteNote(long, '  ')
    expect(note.title).toBe('chữ chữ chữ chữ chữ chữ chữ chữ')
    expect(note.content.length).toBe(NOTE_LIMITS.content)
    expect(note.content.endsWith('…')).toBe(true)
  })

  it('parseTags: tách theo dấu phẩy, bỏ #, trống và trùng, tối đa 5 nhãn, mỗi nhãn ≤ 24 ký tự', () => {
    expect(parseTags(' mẹ, #xin lỗi ,, Mẹ, a,b,c,d,e')).toEqual(['mẹ', 'xin lỗi', 'a', 'b', 'c'])
    expect(parseTags('x'.repeat(40))).toEqual(['x'.repeat(NOTE_LIMITS.tag)])
    expect(parseTags('   ')).toEqual([])
  })
})
