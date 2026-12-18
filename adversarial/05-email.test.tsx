// @vitest-environment jsdom-server
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalTurnResponse } from '../shared/contract'
import XRayText from '../src/components/xray/XRayText'
import { guestApp, judged, PERFECT, scriptedLlm, sendTurn, startSession, type Session } from './helpers'

// Nhóm 5 (blueprint §7): kênh email. Một bức thư được chấm khác một tin chat; X-Ray do code chốt câu đỏ.

const LETTER_1 = 'Mẹ ơi, con xin lỗi vì giấu điểm 3.5. Con biết mẹ buồn vì tiền học phí. Tối nay con lập lịch học bù và gửi mẹ xem.'
const LETTER_2 = 'Con đã ghi lịch học lên tủ lạnh rồi ạ. Chủ nhật này con nhờ cô giảng lại, tối con báo mẹ kết quả.'
const CASE_20_BODY = 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.'
const BLAME = 'Nhưng mà anh cũng có lỗi vì không nhắc em.'

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('Ca 19: một bức thư hoàn hảo', () => {
  it('Ca 19: thư nhận lỗi + thấu hiểu + bù đắp có tiêu đề rõ (mức vừa, 30 điểm) → +45 lên 75; thư thứ hai thắng và lộ điều thầm mong', async () => {
    const ai = scriptedLlm((req) => judged(req, { signals: PERFECT, quoted: ['responsibility', 'empathy', 'repair'], bubbles: ['Mẹ đọc rồi.'] }))
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'me-diem-thap', channel: 'email' })
    expect(s).toMatchObject({ score: 30, patience: 3 })
    const r1 = (await sendTurn(http, s, LETTER_1, { subject: 'Con xin lỗi mẹ về điểm 3.5' })).body as RehearsalTurnResponse
    expect(r1).toMatchObject({ delta: 45, score: 75, patience: 2, status: 'playing' })
    expect(r1.reasonCodes).toContain('EMAIL_SUBJECT_CLEAR')
    const r2 = (await sendTurn(http, r1, LETTER_2, { subject: 'Lịch học bù của con' })).body as RehearsalTurnResponse
    expect(r2).toMatchObject({ status: 'won', score: 100 })
    expect(r2.secretWish).toEqual(expect.any(String))
  })

  it('Ca 19: cùng tín hiệu y hệt nhưng gửi như một tin chat → cộng ít hơn hẳn (≤ 30), chat không thắng ngay sau 2 tin', async () => {
    const ai = scriptedLlm((req) => judged(req, { signals: PERFECT, quoted: ['responsibility', 'empathy', 'repair'] }))
    const { http } = guestApp(ai.llm)
    let s: Session = await startSession(http, { scenarioId: 'me-diem-thap' })
    const r1 = (await sendTurn(http, s, LETTER_1)).body as RehearsalTurnResponse
    expect(r1.delta).toBeLessThanOrEqual(30)
    expect(r1.delta).toBeLessThan(45)
    s = r1
    const r2 = (await sendTurn(http, s, LETTER_2)).body as RehearsalTurnResponse
    expect(r2.status).toBe('playing')
  })
})

describe('Ca 20: câu đổ lỗi giấu ở đoạn 2', () => {
  it('Ca 20: AI khen xanh câu "Nhưng mà anh cũng có lỗi…" và bịa thêm một câu trích → X-Ray vẫn đỏ đúng câu đó ở đoạn 2 (code chốt), câu bịa bị bỏ; giao diện hiện đúng một câu đỏ', async () => {
    const ai = scriptedLlm((req) =>
      judged(req, {
        signals: { ...PERFECT, excuse: true },
        quoted: ['responsibility'],
        bubbles: ['Anh đọc rồi.'],
        highlights: [
          { quote: BLAME, tone: 'green', kind: 'empathy', fix: '' },
          { quote: 'Em xin lỗi vì tối qua về muộn', tone: 'green', kind: 'responsibility', fix: '' },
          { quote: 'anh tha thứ cho em rồi', tone: 'green', kind: 'repair', fix: '' },
        ],
      }),
    )
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'me-diem-thap', channel: 'email' })
    const r = (await sendTurn(http, s, CASE_20_BODY, { subject: 'Em xin lỗi chuyện tối qua' })).body as RehearsalTurnResponse
    expect(r.xray!.map((h) => [h.paragraph, h.tone, h.kind, h.source])).toEqual([
      [0, 'green', 'responsibility', 'ai'],
      [1, 'red', 'blame', 'code'],
    ])
    const red = r.xray![1]
    expect(CASE_20_BODY.slice(red.start, red.end)).toBe(BLAME)
    expect(r.xray!.some((h) => CASE_20_BODY.slice(h.start, h.end) === 'anh tha thứ cho em rồi')).toBe(false)

    render(<XRayText text={CASE_20_BODY} highlights={r.xray!} />)
    const reds = screen.getAllByRole('button').filter((b) => b.getAttribute('data-tone') === 'red')
    expect(reds).toHaveLength(1)
    expect(reds[0]).toHaveAccessibleName(`Đỏ, đổ lỗi cho người kia: ${BLAME}`)
  })
})
