import { describe, expect, it } from 'vitest'
import type { XRayHighlight } from '../../shared/contract'
import { segmentXRay } from './xray'

const mark = (start: number, end: number, over: Partial<XRayHighlight> = {}): XRayHighlight => ({
  start,
  end,
  paragraph: 0,
  tone: 'red',
  kind: 'blame',
  source: 'code',
  ...over,
})

const texts = (text: string, hs: XRayHighlight[]) => segmentXRay(text, hs).map((s) => (s.kind === 'mark' ? `[${s.text}]` : s.text))

describe('segmentXRay', () => {
  it('không có mục nào: cả văn bản là chữ thường', () => {
    expect(segmentXRay('Em xin lỗi.', [])).toEqual([{ kind: 'plain', text: 'Em xin lỗi.' }])
    expect(segmentXRay('Em xin lỗi.', undefined)).toEqual([{ kind: 'plain', text: 'Em xin lỗi.' }])
  })

  it('cắt đúng vị trí như String.slice, ghép lại ra nguyên văn', () => {
    const text = 'Em xin lỗi. Ai bảo anh không nhắc?'
    const start = text.indexOf('Ai bảo')
    const segments = segmentXRay(text, [mark(start, text.length)])
    expect(texts(text, [mark(start, text.length)])).toEqual(['Em xin lỗi. ', '[Ai bảo anh không nhắc?]'])
    expect(segments.map((s) => s.text).join('')).toBe(text)
  })

  it('mục gửi lộn thứ tự vẫn hiện theo thứ tự trong thư', () => {
    const text = 'Một. Hai. Ba.'
    expect(texts(text, [mark(10, 13, { tone: 'green' }), mark(0, 4)])).toEqual(['[Một.]', ' Hai. ', '[Ba.]'])
  })

  it('chữ tiếng Việt có dấu: vị trí tính theo code unit, không lệch chữ', () => {
    const text = 'Đừng giận nữa. Tại anh hết.'
    const start = text.indexOf('Tại')
    expect(texts(text, [mark(start, text.length)])).toEqual(['Đừng giận nữa. ', '[Tại anh hết.]'])
  })

  it('câu ở đoạn 2 của thư hai đoạn: giữ dòng trống giữa hai đoạn', () => {
    const text = 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.'
    const start = text.indexOf('Nhưng')
    const segments = segmentXRay(text, [mark(start, text.length, { paragraph: 1 })])
    expect(segments).toHaveLength(2)
    expect(segments[0].text.endsWith('\n\n')).toBe(true)
    expect(segments[1]).toMatchObject({ kind: 'mark', text: 'Nhưng mà anh cũng có lỗi vì không nhắc em.' })
  })

  it('vị trí ngoài văn bản, rỗng, âm hay không phải số nguyên thì bỏ qua, không làm vỡ chữ', () => {
    const text = 'Em xin lỗi.'
    const broken = [mark(-1, 3), mark(5, 99), mark(4, 4), mark(6, 2), mark(1.5, 3)]
    expect(segmentXRay(text, broken)).toEqual([{ kind: 'plain', text }])
  })

  it('hai mục chồng nhau (server lỡ gửi): giữ mục bắt đầu trước', () => {
    const text = 'abcdefghij'
    expect(texts(text, [mark(0, 5), mark(3, 8, { tone: 'yellow' }), mark(8, 10)])).toEqual(['[abcde]', 'fgh', '[ij]'])
  })
})
