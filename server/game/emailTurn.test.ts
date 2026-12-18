import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '../../shared/contract'
import { EMAIL_LIMITS } from '../../shared/contract'
import { findScenario } from '../../shared/scenarios'
import type { Llm, LlmRequest } from '../llm'
import { buildTurnSystemPrompt, TURN_JSON_SCHEMA, turnJsonSchema } from '../turnPrompt'
import type { EngineResult, TurnLlms } from './turnEngine'
import { composeEmailForLlm, runTurn, toEmailBody } from './turnEngine'

// Lượt email (W3, F56–F57) ở tầng engine và prompt.

const me = findScenario('me-diem-thap')!
const maya = findScenario('me-diem-thap', 'en')!
const OPENING: ChatMessage = { role: 'partner', text: 'Con giải thích cho mẹ xem?' }
const PERFECT = { responsibility: 2, empathy: 2, repair: 2, respect: 1 }
const BODY = 'Mẹ ơi, con xin lỗi vì giấu điểm.\n\nNhưng mà mẹ cũng có lỗi vì không hỏi con.'

function scripted(...outputs: object[]) {
  const calls: LlmRequest[] = []
  const llm: Llm = {
    async generateJson(req) {
      calls.push(req)
      return JSON.stringify(outputs[Math.min(calls.length - 1, outputs.length - 1)])
    },
  }
  return { llm, calls }
}

const asTurn = (r: EngineResult | null) => {
  if (!r || r.kind !== 'turn') throw new Error(`mong một lượt thường, nhận ${JSON.stringify(r)}`)
  return r
}
const emailState = { scenario: me, score: 30, turnsUsed: 0, history: [OPENING], channel: 'email' as const, mode: 'ranked' as const, patience: 3 }

describe('schema lượt email', () => {
  it('thứ tự safetyCrisis → signals → evidence → highlights → bubbles; mọi object strict', () => {
    const schema = turnJsonSchema('apology', 'combined', 'email') as { properties: Record<string, { items?: object }>; required: string[]; additionalProperties: boolean }
    expect(Object.keys(schema.properties)).toEqual(['safetyCrisis', 'signals', 'evidence', 'highlights', 'bubbles'])
    expect(schema.required).toEqual(Object.keys(schema.properties))
    expect(schema.properties.highlights.items).toMatchObject({
      required: ['quote', 'tone', 'kind', 'fix'],
      additionalProperties: false,
      properties: { tone: { enum: ['red', 'yellow', 'green'] } },
    })
    const judge = turnJsonSchema('difficult_talk', 'judge', 'email') as { properties: object }
    expect(Object.keys(judge.properties)).toEqual(['safetyCrisis', 'signals', 'evidence', 'highlights'])
    expect(turnJsonSchema('apology', 'actor', 'email')).toEqual(turnJsonSchema('apology', 'actor'))
  })

  it('schema chat không đổi (không có highlights)', () => {
    expect(turnJsonSchema('apology', 'combined', 'chat')).toEqual(TURN_JSON_SCHEMA)
    expect(JSON.stringify(TURN_JSON_SCHEMA)).not.toContain('highlights')
  })
})

describe('prompt lượt email', () => {
  it('VI: chấm cả thư (tiêu đề + thân thư), soi từng câu, trả lời MỘT thư không có dòng tiêu đề', () => {
    const p = buildTurnSystemPrompt(me, 30, 3, { channel: 'email', patience: 3 })
    expect(p).toContain('# Kênh: email')
    expect(p).toContain('"Tiêu đề: …"')
    expect(p).toContain('# highlights')
    expect(p).toContain('MỘT thư')
    expect(p).toContain('KHÔNG viết dòng tiêu đề')
    expect(p).toContain('"safetyCrisis", "signals", "evidence", "highlights", "bubbles"')
  })

  it('EN: cùng các ý, bằng tiếng Anh', () => {
    const p = buildTurnSystemPrompt(maya, 30, 3, { channel: 'email' })
    expect(p).toContain('# Channel: email')
    expect(p).toContain('"Subject: …"')
    expect(p).toContain('ONE email')
    expect(p).toContain('# highlights')
  })

  it('pha diễn viên của email: không thấy điều thầm mong, không có phần chấm', () => {
    const p = buildTurnSystemPrompt(me, 50, 2, { channel: 'email', part: 'actor', actorBrief: { emotion: 'sulky', delta: 10, reasonCodes: [] } })
    expect(p).not.toContain('# highlights')
    expect(p).toContain('MỘT thư')
    expect(p).not.toContain('Tin mới nhất của người chơi là MỘT bức thư')
  })

  it('prompt chat không nhắc gì tới email', () => {
    expect(buildTurnSystemPrompt(me, 30, 10)).not.toMatch(/email|highlights/)
  })
})

describe('toEmailBody và composeEmailForLlm', () => {
  it('gộp bong bóng thành đoạn, bỏ phần tử rỗng hay sai dạng', () => {
    expect(toEmailBody(['Mẹ đọc rồi.', { text: 'Tối nay nói chuyện.' }, '', 3, null])).toBe('Mẹ đọc rồi.\n\nTối nay nói chuyện.')
    expect(toEmailBody([' ', {}])).toBe('')
  })

  it('bỏ dòng tiêu đề lỡ viết ở đầu thân thư', () => {
    expect(toEmailBody(['Subject: Re: sorry\nOk, I read it.'])).toBe('Ok, I read it.')
    expect(toEmailBody(['Tiêu đề: Re: Xin lỗi\n\nMẹ đọc rồi.'])).toBe('Mẹ đọc rồi.')
  })

  it('kẹp ≤ 900 ký tự ở ranh giới câu', () => {
    const body = toEmailBody(['Mẹ đọc rồi. '.repeat(120)])
    expect(body.length).toBeLessThanOrEqual(EMAIL_LIMITS.replyBody)
    expect(body.endsWith('.')).toBe(true)
  })

  it('tiêu đề trống hiện "(no subject)" ở tiếng Anh', () => {
    expect(composeEmailForLlm('', 'Hi Mum.', 'en')).toBe('Subject: (no subject)\n\nHi Mum.')
  })
})

describe('runTurn kênh email', () => {
  it('bằng chứng kiểm trên cả lá thư: trích từ tiêu đề cũng được tính', async () => {
    const { llm } = scripted({
      safetyCrisis: 'none',
      signals: PERFECT,
      evidence: [
        { signal: 'responsibility', quote: 'Con xin lỗi mẹ về điểm 3.5' },
        { signal: 'empathy', quote: 'con xin lỗi vì giấu điểm' },
        { signal: 'repair', quote: 'tối nay con học bù' },
      ],
      highlights: [],
      bubbles: ['Mẹ đọc rồi.'],
    })
    const r = asTurn(await runTurn(llm, emailState, BODY, { subject: 'Con xin lỗi mẹ về điểm 3.5', rand: () => 0.5 }))
    expect(r.downgraded).toEqual(['repair'])
    expect(r.outcome.reasonCodes).toContain('EMAIL_SUBJECT_CLEAR')
    expect(r.xray).toEqual([expect.objectContaining({ tone: 'red', kind: 'blame', paragraph: 1 })])
    expect(r.replySubject).toBe('Re: Con xin lỗi mẹ về điểm 3.5')
  })

  it('đo văn mẫu theo kênh email: thư dài, trang trọng không bị coi là văn mẫu', async () => {
    const { llm } = scripted({ safetyCrisis: 'none', signals: { responsibility: 1 }, evidence: [], highlights: [], bubbles: ['Ừ.'] })
    const formal = `Kính gửi mẹ,\n\n${'Con xin lỗi vì đã giấu điểm và làm mẹ lo lắng suốt tuần qua. '.repeat(5)}\n\nCon của mẹ.`
    const r = asTurn(await runTurn(llm, emailState, formal, { subject: 'Thư gửi mẹ' }))
    expect(r.outcome.reasonCodes).not.toContain('ROBOTIC_TONE')
  })

  it('gói Pro: Judge nhận schema có highlights, Actor chỉ viết thư; X-Ray lấy từ Judge', async () => {
    const judge = scripted({
      safetyCrisis: 'none',
      signals: PERFECT,
      evidence: [],
      highlights: [{ quote: 'con xin lỗi vì giấu điểm', tone: 'green', kind: 'responsibility', fix: '' }],
    })
    const actor = scripted({ bubbles: ['Mẹ đọc rồi.', 'Tối nay nói chuyện.'] })
    const llms: TurnLlms = { pipeline: 'dual', combined: judge.llm, judge: judge.llm, actor: actor.llm }
    const r = asTurn(await runTurn(llms, emailState, BODY, { subject: 'Xin lỗi mẹ' }))
    expect(Object.keys((judge.calls[0].jsonSchema as { properties: object }).properties)).toContain('highlights')
    expect(Object.keys((actor.calls[0].jsonSchema as { properties: object }).properties)).toEqual(['bubbles'])
    expect(actor.calls[0].message.startsWith('Tiêu đề: Xin lỗi mẹ')).toBe(true)
    expect(r.reply).toBe('Mẹ đọc rồi.\n\nTối nay nói chuyện.')
    expect(r.xray!.map((h) => [h.tone, h.source])).toEqual([
      ['green', 'ai'],
      ['red', 'code'],
    ])
  })
})
