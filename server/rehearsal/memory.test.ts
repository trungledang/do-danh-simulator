import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '../../shared/contract'
import { appendTurn, buildSummary, MEMORY_WINDOW_TURNS, summarizedTurns, type Memory } from './memory'

const OPTS = { lang: 'vi' as const, partnerName: 'Mẹ' }
const opening: Memory = { window: [{ role: 'partner', text: 'Con giải thích đi.' }], summary: null }

function playTo(n: number): Memory {
  let mem = opening
  for (let i = 1; i <= n; i++) mem = appendTurn(mem, { user: `con nhắn lượt ${i}`, partner: `mẹ đáp lượt ${i}`, turnIndex: i }, OPTS)
  return mem
}

describe('summarizedTurns: lượt nào đã vào tóm tắt', () => {
  it('chưa tới 12 lượt thì chưa gộp gì', () => {
    for (let t = 0; t < MEMORY_WINDOW_TURNS; t++) expect(summarizedTurns(t)).toBe(0)
  })
  it('lượt 12 gộp 10 lượt đầu, lượt 22 gộp tới 20, giữa chừng giữ nguyên', () => {
    expect(summarizedTurns(12)).toBe(10)
    expect(summarizedTurns(21)).toBe(10)
    expect(summarizedTurns(22)).toBe(20)
    expect(summarizedTurns(32)).toBe(30)
  })
})

describe('appendTurn: cửa sổ cuộn', () => {
  it('11 lượt đầu giữ nguyên câu mở đầu và mọi tin, không có tóm tắt', () => {
    const mem = playTo(11)
    expect(mem.window).toHaveLength(1 + 22)
    expect(mem.summary).toBeNull()
  })

  it('lượt 12 gộp: còn đúng 2 lượt gần nhất, tóm tắt trích lời cả hai bên', () => {
    const mem = playTo(12)
    expect(mem.window.map((m) => m.text)).toEqual(['con nhắn lượt 11', 'mẹ đáp lượt 11', 'con nhắn lượt 12', 'mẹ đáp lượt 12'])
    expect(mem.summary).toContain('Tới lượt 10:')
    expect(mem.summary).toContain('con nhắn lượt 10')
    expect(mem.summary).toContain('Mẹ từng nhắn')
    expect(mem.summary).not.toContain('lượt 11')
  })

  it('lần gộp thứ hai nối sau tóm tắt cũ, cửa sổ không bao giờ quá 23 tin', () => {
    let mem = opening
    for (let i = 1; i <= 40; i++) {
      mem = appendTurn(mem, { user: `tin ${i}`, partner: `đáp ${i}`, turnIndex: i }, OPTS)
      expect(mem.window.length).toBeLessThanOrEqual(23)
    }
    // gộp ở lượt 12, 22, 32: mỗi lần một dòng, dòng mới nhất ở cuối
    expect(mem.summary?.split('\n').map((l) => l.slice(0, 12))).toEqual(['Tới lượt 10:', 'Tới lượt 20:', 'Tới lượt 30:'])
  })
})

describe('buildSummary', () => {
  it('cắt câu dài, giới hạn độ dài tổng, tiếng Anh dùng chữ tiếng Anh', () => {
    const long: ChatMessage[] = [{ role: 'user', text: 'a'.repeat(300) }]
    const s = buildSummary(`${'x'.repeat(2000)}\nUp to turn 10: ok`, long, { lang: 'en', partnerName: 'Mum', uptoTurn: 20 })
    expect([...s].length).toBeLessThanOrEqual(700)
    expect(s).toContain('Up to turn 10: ok')
    expect(s).not.toContain('xxx')
    expect(s).toContain('Up to turn 20:')
    expect(s).toContain('The player wrote')
    expect(s).toContain('…')
  })
})
