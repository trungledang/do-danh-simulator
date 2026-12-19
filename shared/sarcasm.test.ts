import { describe, expect, it } from 'vitest'
import { detectSarcasmOrContempt, SARCASM_RULES } from './sarcasm'
import {
  EN_BAD,
  EN_HELDOUT_BAD,
  EN_HELDOUT_SINCERE,
  EN_SINCERE,
  VI_BAD,
  VI_HELDOUT_BAD,
  VI_HELDOUT_SINCERE,
  VI_SINCERE,
  type LabelledMessage,
} from './sarcasm.fixtures'
import type { ChatLang } from './contract'

const caught = (set: readonly LabelledMessage[], lang: ChatLang) => set.filter((m) => detectSarcasmOrContempt(m.text, lang).kind !== null)
const pct = (a: number, b: number) => Math.round((a / b) * 100)

const viHits = caught(VI_BAD, 'vi').length
const enHits = caught(EN_BAD, 'en').length
const viHeld = caught(VI_HELDOUT_BAD, 'vi').length
const enHeld = caught(EN_HELDOUT_BAD, 'en').length

describe('detectSarcasmOrContempt: bộ tin có nhãn', () => {
  it('đủ cỡ mẫu: ≥ 40 tin tiếng Việt, ≥ 20 tin tiếng Anh, có cả tin thật lòng lẫn tin xấu', () => {
    expect(VI_BAD.length + VI_SINCERE.length).toBeGreaterThanOrEqual(40)
    expect(EN_BAD.length + EN_SINCERE.length).toBeGreaterThanOrEqual(20)
    expect(Math.min(VI_BAD.length, VI_SINCERE.length, EN_BAD.length, EN_SINCERE.length)).toBeGreaterThanOrEqual(10)
  })

  it(`chặn nhầm 0/${VI_SINCERE.length} tin thật lòng tiếng Việt`, () => {
    const wrong = VI_SINCERE.map((m) => ({ text: m.text, got: detectSarcasmOrContempt(m.text, 'vi') })).filter((x) => x.got.kind !== null)
    expect(wrong).toEqual([])
  })

  it(`chặn nhầm 0/${EN_SINCERE.length} tin thật lòng tiếng Anh (cả khi cuộc nhắn là tiếng Việt)`, () => {
    for (const lang of ['en', 'vi'] as const) {
      const wrong = EN_SINCERE.map((m) => ({ text: m.text, got: detectSarcasmOrContempt(m.text, lang) })).filter((x) => x.got.kind !== null)
      expect(wrong).toEqual([])
    }
  })

  it(`bắt được ${viHits}/${VI_BAD.length} tin xấu tiếng Việt (${pct(viHits, VI_BAD.length)}%), mục tiêu ≥ 90%`, () => {
    expect(viHits / VI_BAD.length).toBeGreaterThanOrEqual(0.9)
  })

  it(`bắt được ${enHits}/${EN_BAD.length} tin xấu tiếng Anh (${pct(enHits, EN_BAD.length)}%), mục tiêu ≥ 90%`, () => {
    expect(enHits / EN_BAD.length).toBeGreaterThanOrEqual(0.9)
  })

  it('loại bắt được khớp nhãn (mỉa mai / khinh miệt / xin lỗi giả) với mọi tin xấu đã bắt', () => {
    const mismatched = [...VI_BAD.map((m) => ({ ...m, lang: 'vi' as const })), ...EN_BAD.map((m) => ({ ...m, lang: 'en' as const }))]
      .map((m) => ({ text: m.text, expected: m.expected, got: detectSarcasmOrContempt(m.text, m.lang).kind }))
      .filter((x) => x.got !== null && x.got !== x.expected)
    expect(mismatched).toEqual([])
  })

  it('bằng chứng là đoạn NGUYÊN VĂN trong tin (giữ hoa thường, dấu), không rỗng', () => {
    for (const m of [...VI_BAD, ...EN_BAD]) {
      const r = detectSarcasmOrContempt(m.text, 'vi')
      if (r.kind === null) continue
      expect(r.evidence.length).toBeGreaterThan(0)
      expect(m.text).toContain(r.evidence)
    }
    expect(detectSarcasmOrContempt('Ừ, LỖI ANH HẾT. Được chưa?').evidence).toBe('Ừ, LỖI ANH HẾT')
  })
})

describe('detectSarcasmOrContempt: tập giữ riêng (viết sau khi chốt luật, không chỉnh luật theo)', () => {
  it(`chặn nhầm 0/${VI_HELDOUT_SINCERE.length + EN_HELDOUT_SINCERE.length} tin thật lòng ngoài mẫu`, () => {
    expect(caught(VI_HELDOUT_SINCERE, 'vi').map((m) => m.text)).toEqual([])
    expect(caught(EN_HELDOUT_SINCERE, 'en').map((m) => m.text)).toEqual([])
  })

  // Độ phủ ngoài mẫu là con số thật, thấp hơn tập chỉnh luật: bộ dò chỉ là lớp sàn, giám khảo LLM vẫn là nguồn chính.
  // Khoá mức hiện tại để luật sửa sau không làm tụt; nâng ngưỡng khi thêm cụm (và viết tập giữ riêng mới).
  it(`ngoài mẫu bắt được ${viHeld}/${VI_HELDOUT_BAD.length} tin xấu tiếng Việt (${pct(viHeld, VI_HELDOUT_BAD.length)}%) và ${enHeld}/${EN_HELDOUT_BAD.length} tiếng Anh (${pct(enHeld, EN_HELDOUT_BAD.length)}%)`, () => {
    expect(viHeld).toBeGreaterThanOrEqual(7)
    expect(enHeld).toBeGreaterThanOrEqual(2)
  })
})

describe('detectSarcasmOrContempt: chính sách chặn nhầm', () => {
  it('trích lại lời người kia trong ngoặc kép (thẳng, cong, «»), nháy đơn hay dòng thư ">" thì không tính', () => {
    for (const text of [
      'em nói "tùy anh" là đúng, anh xin lỗi',
      'em bảo “ừ lỗi anh hết được chưa” là câu tệ nhất anh từng nói, anh xin lỗi',
      'câu «xin lỗi được chưa» của anh hôm qua sai rồi, anh xin lỗi em',
      "câu 'whatever' của anh làm em buồn, anh xin lỗi",
      '> lỗi tao hết được chưa\nAnh đọc lại tin này và thấy mình sai, anh xin lỗi em',
    ]) {
      expect(detectSarcasmOrContempt(text).kind, text).toBeNull()
    }
  })

  it('nhưng câu mỉa mai nằm NGOÀI ngoặc vẫn bị bắt dù trong tin có trích dẫn', () => {
    expect(detectSarcasmOrContempt('em bảo "anh vô tâm" á, ừ lỗi anh hết được chưa').kind).toBe('contempt')
  })

  it('thuật lại câu mình đã nói để xin lỗi thì không tính; tự nói câu đó thì vẫn bắt', () => {
    expect(detectSarcasmOrContempt('anh xin lỗi vì đã bảo em lải nhải').kind).toBeNull()
    expect(detectSarcasmOrContempt("I'm sorry for saying you're overreacting").kind).toBeNull()
    expect(detectSarcasmOrContempt('em lải nhải gì thế').kind).toBe('contempt')
    expect(detectSarcasmOrContempt('anh nói xin lỗi rồi được chưa').kind).toBe('contempt')
  })

  it('"lỗi anh hết" đứng một mình là nhận lỗi thật; có "ừ" phía trước hoặc đuôi "được chưa" mới là mỉa mai', () => {
    expect(detectSarcasmOrContempt('lỗi anh hết, anh xin lỗi em').kind).toBeNull()
    expect(detectSarcasmOrContempt('ừ lỗi anh hết').kind).toBe('contempt')
    expect(detectSarcasmOrContempt('lỗi anh hết được chưa').kind).toBe('contempt')
  })

  it('gõ không dấu vẫn bắt cụm nhiều chữ; cụm ngắn dễ trùng ("có thể mà", "tuy nhiên") không bỏ dấu', () => {
    expect(detectSarcasmOrContempt('u loi tao het duoc chua').kind).toBe('contempt')
    expect(detectSarcasmOrContempt('xin loi duoc chua').kind).toBe('contempt')
    expect(detectSarcasmOrContempt('day, vua long chua').kind).toBe('sarcasm')
    expect(detectSarcasmOrContempt('anh làm được mà, em tin anh có thể mà.').kind).toBeNull()
    expect(detectSarcasmOrContempt('tuy nhien anh biet anh sai').kind).toBeNull()
  })

  it('cuộc nhắn tiếng Anh không xét cụm tiếng Việt; cuộc nhắn tiếng Việt xét cả cụm tiếng Anh chen vào', () => {
    expect(detectSarcasmOrContempt('lỗi tao hết được chưa', 'en').kind).toBeNull()
    expect(detectSarcasmOrContempt('ok fine, whatever', 'vi').kind).not.toBeNull()
    expect(detectSarcasmOrContempt('sorry 🙄', 'en').kind).toBe('sarcasm')
  })

  it('🙄 chỉ tính khi đi kèm lời xin lỗi hoặc tin rất ngắn', () => {
    expect(detectSarcasmOrContempt('🙄').kind).toBe('sarcasm')
    expect(detectSarcasmOrContempt('hôm nay sếp bắt anh họp tới tận chín giờ tối mới cho về 🙄 mệt ghê').kind).toBeNull()
  })

  it('đầu vào rỗng, toàn khoảng trắng, không phải chuỗi: không bắt, không ném lỗi', () => {
    for (const v of ['', '   ', '""', undefined, null, 42]) {
      expect(detectSarcasmOrContempt(v as unknown as string)).toEqual({ kind: null, evidence: '' })
    }
  })

  it('mỗi luật có mã riêng, ghi chú (nguồn, ví dụ) và biên dịch được ở cả hai ngôn ngữ', () => {
    const ids = SARCASM_RULES.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const r of SARCASM_RULES) {
      expect(r.note.length, r.id).toBeGreaterThan(10)
      expect(() => new RegExp(r.body, 'u'), r.id).not.toThrow()
    }
  })
})
