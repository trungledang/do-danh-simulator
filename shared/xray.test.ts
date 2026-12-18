import { describe, expect, it } from 'vitest'
import type { XRayHighlight } from './contract'
import { buildXRay, codeHighlights, fromAiHighlights, mergeHighlights, splitSentences, XRAY_MAX_ITEMS } from './xray'

const VI = { lang: 'vi', channel: 'email' } as const
const EN = { lang: 'en', channel: 'email' } as const
const CASE_20 = 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.'

const texts = (t: string, spans: { start: number; end: number }[]) => spans.map((s) => t.trim().slice(s.start, s.end))

describe('splitSentences', () => {
  it('tách theo . ! ? … và xuống dòng, giữ nguyên dấu tiếng Việt', () => {
    const t = 'Mẹ ơi con sai rồi! Con hứa mà… Mẹ có giận không?\nCon thương mẹ'
    expect(texts(t, splitSentences(t))).toEqual(['Mẹ ơi con sai rồi!', 'Con hứa mà…', 'Mẹ có giận không?', 'Con thương mẹ'])
  })

  it('đoạn văn cách nhau bằng một hay nhiều dòng trống (kể cả dòng chỉ có dấu cách)', () => {
    const t = 'Đoạn một. Câu hai.\n\n\n  Đoạn hai.\n \nĐoạn ba'
    expect(splitSentences(t).map((s) => s.paragraph)).toEqual([0, 0, 1, 2])
  })

  it('vị trí tính trên văn bản đã trim, theo String.slice', () => {
    const raw = '   \n Xin lỗi anh.  Em sai rồi.  \n'
    const spans = splitSentences(raw)
    expect(spans[0]).toEqual({ start: 0, end: 'Xin lỗi anh.'.length, paragraph: 0 })
    expect(texts(raw, spans)).toEqual(['Xin lỗi anh.', 'Em sai rồi.'])
  })

  it('không cắt ở số thập phân hay dấu chấm giữa từ; dấu đóng ngoặc theo câu', () => {
    const t = 'Điểm 3.5 thật tệ. Mẹ nói "con lười." Đúng vậy (con biết.) Hết'
    expect(texts(t, splitSentences(t))).toEqual(['Điểm 3.5 thật tệ.', 'Mẹ nói "con lười."', 'Đúng vậy (con biết.)', 'Hết'])
  })

  it('chuỗi rỗng, toàn khoảng trắng, không phải chuỗi → []', () => {
    expect(splitSentences('')).toEqual([])
    expect(splitSentences(' \n\n ')).toEqual([])
    expect(splitSentences(undefined as unknown as string)).toEqual([])
  })
})

describe('codeHighlights: luật tất định', () => {
  it('ca 20: câu đổ lỗi ẩn ở đoạn 2 bị bôi đỏ cả câu, đúng đoạn 1', () => {
    const out = codeHighlights(CASE_20, VI)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ tone: 'red', kind: 'blame', paragraph: 1, source: 'code' })
    expect(CASE_20.slice(out[0].start, out[0].end)).toBe('Nhưng mà anh cũng có lỗi vì không nhắc em.')
    expect(out[0].fix).toBe('Bỏ câu quy lỗi, nói về việc mình làm và cảm xúc của người kia.')
  })

  it('đổ lỗi tiếng Việt: nhiều cách nói, không phân biệt hoa thường', () => {
    for (const line of ['Cũng tại anh không nói trước.', 'Ai bảo em không nhắc.', 'Lỗi đâu phải của em.', 'Không phải tại em đâu.', 'MẸ CŨNG CÓ LỖI mà.']) {
      expect(codeHighlights(line, VI)[0], line).toMatchObject({ tone: 'red', kind: 'blame' })
    }
  })

  it('đổ lỗi tiếng Anh, kể cả dấu nháy cong', () => {
    for (const line of ['You made me late.', 'It’s your fault too.', "If you hadn't shouted, I would have come.", 'You always do this.', 'To be fair, you never asked.']) {
      expect(codeHighlights(line, EN)[0], line).toMatchObject({ tone: 'red', kind: 'blame' })
    }
  })

  it('chống chế: chỉ tính khi câu MỞ ĐẦU bằng "nhưng em bận…" / "but I was…"', () => {
    expect(codeHighlights('Nhưng em bận thật mà.', VI)[0]).toMatchObject({ tone: 'red', kind: 'defensive' })
    expect(codeHighlights('But I was tired.', EN)[0]).toMatchObject({ tone: 'red', kind: 'defensive', fix: expect.stringContaining('own your part') })
    expect(codeHighlights('I was just trying to help.', EN)[0]).toMatchObject({ kind: 'defensive' })
    expect(codeHighlights('Em biết nhưng em bận nên quên.', VI)).toEqual([])
  })

  it('câu rỗng bị bôi vàng', () => {
    expect(codeHighlights('Thôi thì mình bỏ qua nhé.', VI)[0]).toMatchObject({ tone: 'yellow', kind: 'empty' })
    expect(codeHighlights('Mong anh hiểu cho em.', VI)[0]).toMatchObject({ tone: 'yellow', kind: 'empty' })
    expect(codeHighlights('I hope this email finds you well.', EN)[0]).toMatchObject({ tone: 'yellow', kind: 'empty' })
  })

  it('câu đồng cảm khuôn mẫu (theo shared/robotic.ts) bị bôi vàng đúng câu chứa nó', () => {
    const t = 'Em xin lỗi anh. Em hoàn toàn hiểu cảm xúc của anh. Mai em qua.'
    const out = codeHighlights(t, VI)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ tone: 'yellow', kind: 'template' })
    expect(t.slice(out[0].start, out[0].end)).toBe('Em hoàn toàn hiểu cảm xúc của anh.')
  })

  it('không bắt nhầm: "tại" trong "tại nhà", "có lỗi" của chính mình, câu xin lỗi bình thường', () => {
    for (const line of ['Em ở tại nhà cả tối.', 'Em có lỗi với anh.', 'Em xin lỗi, mai em đón anh lúc 6 giờ nhé.', 'Ai cũng có lúc sai.', 'Em bảo rồi mà.']) {
      expect(codeHighlights(line, VI), line).toEqual([])
    }
  })

  it('gợi ý sửa theo ngôn ngữ phiên', () => {
    expect(codeHighlights('You made me do it.', EN)[0].fix).toBe('Drop the blame: talk about what you did and how they felt.')
  })
})

describe('fromAiHighlights: chỉ tin câu trích có thật', () => {
  it('khớp nguyên văn trước, rồi không phân biệt hoa thường', () => {
    const out = fromAiHighlights(CASE_20, [
      { quote: 'Em xin lỗi vì tối qua về muộn', tone: 'green', kind: 'responsibility', fix: '' },
      { quote: 'KHÔNG NHẮC EM', tone: 'yellow', kind: 'minimize', fix: 'nhẹ hơn' },
    ])
    expect(out).toHaveLength(2)
    expect(CASE_20.slice(out[0].start, out[0].end)).toBe('Em xin lỗi vì tối qua về muộn')
    expect(out[0]).toMatchObject({ paragraph: 0, tone: 'green', kind: 'responsibility', source: 'ai' })
    expect(out[0].fix).toBeUndefined()
    expect(CASE_20.slice(out[1].start, out[1].end)).toBe('không nhắc em')
    expect(out[1]).toMatchObject({ paragraph: 1, fix: 'nhẹ hơn' })
  })

  it('câu trích ở dạng tổ hợp dấu (NFD) hay xuống dòng khác vẫn tìm ra đúng chỗ', () => {
    const t = 'Anh xin lỗi.\nAnh   sẽ đón em.'
    const out = fromAiHighlights(t, [{ quote: 'anh sẽ đón em'.normalize('NFD'), tone: 'green', kind: 'repair', fix: '' }])
    expect(t.slice(out[0].start, out[0].end)).toBe('Anh   sẽ đón em')
  })

  it('bỏ câu bịa, câu quá ngắn, tone/kind lạ, phần tử sai dạng; kẹp fix ≤ 200 ký tự', () => {
    const out = fromAiHighlights(CASE_20, [
      { quote: 'anh tha cho em rồi', tone: 'green', kind: 'repair', fix: '' },
      { quote: 'em', tone: 'red', kind: 'blame', fix: '' },
      { quote: 'Em xin lỗi', tone: 'purple', kind: 'blame', fix: '' },
      { quote: 'Em xin lỗi', tone: 'red', kind: 'flattery', fix: '' },
      null,
      'Em xin lỗi',
      { quote: 42, tone: 'red', kind: 'blame' },
      { quote: 'tối qua về muộn', tone: 'yellow', kind: 'empty', fix: 'x'.repeat(500) },
    ])
    expect(out).toHaveLength(1)
    expect([...out[0].fix!].length).toBeLessThanOrEqual(200)
  })

  it('không phải mảng → []', () => {
    expect(fromAiHighlights(CASE_20, { quote: 'Em' })).toEqual([])
    expect(fromAiHighlights(CASE_20, undefined)).toEqual([])
  })
})

const h = (start: number, end: number, tone: XRayHighlight['tone'], source: XRayHighlight['source'] = 'ai'): XRayHighlight => ({
  start,
  end,
  paragraph: 0,
  tone,
  kind: tone === 'red' ? 'blame' : tone === 'yellow' ? 'empty' : 'empathy',
  source,
})

describe('mergeHighlights', () => {
  it('không chồng nhau, xếp theo vị trí; trùng chỗ thì đỏ > vàng > xanh', () => {
    const out = mergeHighlights([h(10, 20, 'yellow', 'code')], [h(0, 5, 'green'), h(15, 30, 'red'), h(28, 40, 'green')])
    expect(out.map((x) => [x.start, x.tone])).toEqual([
      [0, 'green'],
      [15, 'red'],
    ])
  })

  it('cùng mức thì code thắng AI', () => {
    const out = mergeHighlights([h(0, 10, 'red', 'code')], [h(5, 12, 'red', 'ai')])
    expect(out).toEqual([h(0, 10, 'red', 'code')])
  })

  it(`tối đa ${XRAY_MAX_ITEMS} mục, ưu tiên giữ mục đỏ`, () => {
    const greens = Array.from({ length: 20 }, (_, i) => h(i * 10, i * 10 + 5, 'green'))
    const out = mergeHighlights([h(500, 510, 'red', 'code')], greens)
    expect(out).toHaveLength(XRAY_MAX_ITEMS)
    expect(out.at(-1)).toMatchObject({ start: 500, tone: 'red' })
  })
})

describe('buildXRay', () => {
  it('ca 20: AI bảo câu đổ lỗi là xanh thì vẫn đỏ (chống nịnh)', () => {
    const out = buildXRay(
      CASE_20,
      [
        { quote: 'Nhưng mà anh cũng có lỗi vì không nhắc em.', tone: 'green', kind: 'empathy', fix: '' },
        { quote: 'Em xin lỗi vì tối qua về muộn mà không báo.', tone: 'green', kind: 'responsibility', fix: '' },
      ],
      VI,
    )
    expect(out.map((x) => [x.paragraph, x.tone, x.kind, x.source])).toEqual([
      [0, 'green', 'responsibility', 'ai'],
      [1, 'red', 'blame', 'code'],
    ])
  })

  it('tất định: cùng đầu vào cho cùng kết quả', () => {
    const items = [{ quote: 'tối qua', tone: 'yellow', kind: 'empty', fix: 'a' }]
    expect(buildXRay(CASE_20, items, VI)).toEqual(buildXRay(CASE_20, items, VI))
  })

  it('văn bản có khoảng trắng đầu cuối: vị trí theo bản đã trim', () => {
    const out = buildXRay(`\n\n  ${CASE_20}  \n`, [], VI)
    expect(CASE_20.slice(out[0].start, out[0].end)).toBe('Nhưng mà anh cũng có lỗi vì không nhắc em.')
  })
})
