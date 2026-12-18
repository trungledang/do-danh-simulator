import { describe, expect, it } from 'vitest'
import type { Difficulty } from './contract'
import { buildReasonCodes, buildReasons, clampReply, LEGACY_REASON_TEXT_VI, reasonCodesToLegacyText, computeDelta, emotionFromScore, isInstantBlock, MAX_REPLY_LENGTH, NO_SIGNALS, parseJudgeTurn, startScoreFor, type Signals } from './game'
import { GAME } from './contract'

const s = (over: Partial<Signals>): Signals => ({ ...NO_SIGNALS, ...over })

const PERFECT = s({ responsibility: 2, empathy: 2, repair: 2, respect: 1 })

describe('computeDelta: thang điểm theo nghiên cứu lời xin lỗi + Gottman', () => {
  it('tin nhắn trống rỗng = 0', () => expect(computeDelta(NO_SIGNALS, 50)).toBe(0))

  it('xin lỗi chung chung chỉ được ít điểm', () => {
    const d = computeDelta(s({ responsibility: 1 }), 50)
    expect(d).toBeGreaterThan(0)
    expect(d).toBeLessThanOrEqual(5)
  })

  it('nhận trách nhiệm + bù đắp nặng ký hơn thấu cảm (Lewicki 2016)', () => {
    expect(computeDelta(s({ responsibility: 2, repair: 2 }), 80)).toBeGreaterThan(
      computeDelta(s({ empathy: 2, respect: 1 }), 80),
    )
  })

  it('đang rất giận thì lời dỗ ngấm ít hơn (flooding)', () => {
    expect(computeDelta(PERFECT, 10)).toBeLessThan(computeDelta(PERFECT, 50))
    expect(computeDelta(PERFECT, 50)).toBeLessThan(computeDelta(PERFECT, 80))
  })

  it('"thôi mà, có gì đâu" bị trừ nhưng không thua ngay từ điểm khởi đầu 30', () => {
    const d = computeDelta(s({ minimize: true, trigger: true }), 30)
    expect(d).toBeLessThan(-10)
    expect(30 + d).toBeGreaterThan(0)
  })

  it('khinh miệt (contempt) là tệ nhất', () => {
    expect(computeDelta(s({ contempt: true }), 50)).toBeLessThan(computeDelta(s({ excuse: true }), 50))
  })

  it('lời dỗ tốt kèm viện cớ thì bị kéo xuống', () => {
    expect(computeDelta(s({ ...PERFECT, excuse: true }), 50)).toBeLessThan(computeDelta(PERFECT, 50))
  })

  it('chạm điều thầm mong được thưởng lớn, luôn trong ±30', () => {
    const d = computeDelta(s({ ...PERFECT, secretWish: true }), 90)
    expect(d).toBe(30)
    expect(computeDelta(s({ contempt: true, minimize: true, excuse: true, trigger: true, respect: -1 }), 50)).toBe(-30)
  })

  it('cần ít nhất 4 lượt hoàn hảo để thắng từ 30 (không quá dễ)', () => {
    let score = 30
    let turns = 0
    while (score < 100) {
      score = Math.min(100, score + computeDelta(PERFECT, score))
      turns++
    }
    expect(turns).toBeGreaterThanOrEqual(4)
  })
})

describe('emotionFromScore', () => {
  it.each([
    [0, 'furious'], [19, 'furious'], [20, 'angry'], [44, 'angry'], [45, 'sulky'],
    [69, 'sulky'], [70, 'softening'], [94, 'softening'], [95, 'happy'], [100, 'happy'],
  ] as const)('%i → %s', (score, emotion) => expect(emotionFromScore(score)).toBe(emotion))
})

describe('buildReasons', () => {
  it('liệt kê điểm cộng rồi điểm trừ, tiếng Việt', () => {
    const r = buildReasons(s({ responsibility: 2, repair: 2, excuse: true }))
    expect(r[0]).toMatch(/^✓/)
    expect(r.at(-1)).toMatch(/^✗/)
    expect(r.join(' ')).toMatch(/viện cớ/i)
  })
  it('chạm điều thầm mong thì báo riêng', () => {
    expect(buildReasons(s({ secretWish: true })).join(' ')).toMatch(/thầm mong/i)
  })
  it('không có tín hiệu thì trả mảng rỗng', () => expect(buildReasons(NO_SIGNALS)).toEqual([]))
})

describe('parseJudgeTurn', () => {
  it('parse đủ trường', () => {
    const raw = JSON.stringify({ signals: { ...PERFECT, secretWish: true }, reply: 'Thôi được rồi 😤' })
    expect(parseJudgeTurn(raw)).toEqual({ reply: 'Thôi được rồi 😤', signals: { ...PERFECT, secretWish: true } })
  })
  it('thiếu hoặc sai kiểu signal thì về mặc định an toàn', () => {
    const raw = '{"reply":"Hừ","signals":{"responsibility":7,"empathy":"2","minimize":"yes","respect":-1}}'
    expect(parseJudgeTurn(raw)?.signals).toEqual({ ...NO_SIGNALS, respect: -1 })
  })
  it('không có signals vẫn dùng được reply', () => {
    expect(parseJudgeTurn('{"reply":"Ừ"}')?.signals).toEqual(NO_SIGNALS)
  })
  it.each(['', 'abc', '{"signals":{}}', '{"reply":"  "}'])('null với %j', (raw) => {
    expect(parseJudgeTurn(raw)).toBeNull()
  })
  it('#25: reply quá dài (AI lan man 1000+ ký tự) bị kẹp, để history lượt sau không bị 400', () => {
    const long = 'nếu sáng mai có vấn đề gì về máy chiếu, đừng có hỏi tui. '.repeat(20)
    const out = parseJudgeTurn(JSON.stringify({ reply: long }))!
    expect(out.reply.length).toBeLessThanOrEqual(MAX_REPLY_LENGTH)
  })
})

describe('clampReply (#25)', () => {
  it('ngắn thì giữ nguyên', () => expect(clampReply('Hừ, nói tiếp đi.')).toBe('Hừ, nói tiếp đi.'))

  it('dài thì cắt ở ranh giới câu gần nhất, không cắt giữa câu', () => {
    const text = 'Câu một rất dài nè. ' + 'x'.repeat(30) + '! Câu ba bị cắt bỏ luôn nha.'
    expect(clampReply(text, 55)).toBe('Câu một rất dài nè. ' + 'x'.repeat(30) + '!')
  })

  it('cắt theo xuống dòng như một ranh giới', () => {
    expect(clampReply('dòng đầu\ndòng hai khá là dài dòng', 20)).toBe('dòng đầu')
  })

  it('không có ranh giới câu thì cắt ở khoảng trắng và thêm …', () => {
    const out = clampReply('một hai ba bốn năm sáu bảy tám chín mười', 20)
    expect(out.endsWith('…')).toBe(true)
    expect(out.length).toBeLessThanOrEqual(20)
    expect(out).toBe('một hai ba bốn năm…')
  })

  it('kết quả luôn lọt giới hạn history của server', () => {
    expect(MAX_REPLY_LENGTH).toBeLessThan(1000)
    expect(MAX_REPLY_LENGTH).toBeLessThanOrEqual(GAME.MAX_MESSAGE_LENGTH)
  })
})

describe('độ khó theo nhân vật', () => {
  const turnsToWin = (d: Difficulty) => {
    let score = startScoreFor(d)
    let turns = 0
    while (score < 100) {
      score = Math.min(100, score + computeDelta(PERFECT, score, d))
      turns++
    }
    return turns
  }

  it('điểm khởi đầu: dễ 40 · vừa 30 · khó 25', () => {
    expect([startScoreFor('easy'), startScoreFor('medium'), startScoreFor('hard')]).toEqual([40, 30, 25])
    expect(startScoreFor(undefined)).toBe(30)
  })

  it('dỗ hoàn hảo: dễ ≥ 3 lượt · vừa ≥ 4 · khó ≥ 5', () => {
    expect(turnsToWin('easy')).toBeGreaterThanOrEqual(3)
    expect(turnsToWin('medium')).toBeGreaterThanOrEqual(4)
    expect(turnsToWin('hard')).toBeGreaterThanOrEqual(5)
  })

  it('khó thì trừ nặng hơn, dễ thì nhẹ hơn', () => {
    const bad = s({ excuse: true })
    expect(computeDelta(bad, 50, 'hard')).toBeLessThan(computeDelta(bad, 50, 'medium'))
    expect(computeDelta(bad, 50, 'easy')).toBeGreaterThan(computeDelta(bad, 50, 'medium'))
  })
})

describe('isInstantBlock: câu quá đáng = block ngay', () => {
  it('khinh miệt kèm coi nhẹ / hỗn / chạm điều ghét thì block', () => {
    expect(isInstantBlock(s({ contempt: true, minimize: true }))).toBe(true)
    expect(isInstantBlock(s({ contempt: true, respect: -1 }))).toBe(true)
    expect(isInstantBlock(s({ contempt: true, trigger: true }))).toBe(true)
  })
  it('khinh miệt đơn lẻ hoặc chỉ coi nhẹ thì chưa block (chỉ trừ điểm)', () => {
    expect(isInstantBlock(s({ contempt: true }))).toBe(false)
    expect(isInstantBlock(s({ minimize: true, trigger: true, respect: -1 }))).toBe(false)
  })
  it('#30: câu có nhận lỗi hoặc bù đắp thật thì KHÔNG block ngay, dù bị chấm mỉa mai/hỗn', () => {
    expect(isInstantBlock(s({ contempt: true, respect: -1, responsibility: 2 }))).toBe(false)
    expect(isInstantBlock(s({ contempt: true, trigger: true, repair: 1 }))).toBe(false)
  })
})

describe('buildReasonCodes (v3.0 W0): mã lý do bất biến', () => {
  it('thứ tự: điều thầm mong, ✓, ~, rồi ✗', () => {
    expect(buildReasonCodes(s({ secretWish: true, responsibility: 1, empathy: 2, repair: 2, respect: 1, excuse: true, repeat: true }))).toEqual([
      'SECRET_WISH_HIT', 'EMPATHY_HIGH', 'REPAIR_HIGH', 'RESPECT_HIGH', 'RESPONSIBILITY_PARTIAL', 'EXCUSE', 'REPEAT',
    ])
  })
  it('đủ mọi tín hiệu trừ điểm, block đứng cuối', () => {
    expect(buildReasonCodes(s({ respect: -1, excuse: true, minimize: true, contempt: true, repeat: true, trigger: true }), { isBlocked: true })).toEqual([
      'DISRESPECT', 'EXCUSE', 'MINIMIZE', 'CONTEMPT', 'REPEAT', 'TRIGGER', 'INSTANT_BLOCK',
    ])
  })
  it('mảng trả về bị đóng băng: nơi gọi không sửa được', () => {
    const codes = buildReasonCodes(PERFECT)
    expect(Object.isFrozen(codes)).toBe(true)
    expect(() => (codes as string[]).push('EXCUSE')).toThrow()
  })
  it('không có tín hiệu thì rỗng', () => expect(buildReasonCodes(NO_SIGNALS)).toEqual([]))
  it('reasons (chuỗi) dựng từ mã cho ra đúng chữ v2 cũ, không phá FE đang chạy', () => {
    const sig = s({ responsibility: 2, empathy: 1, repair: 1, respect: 1, minimize: true, trigger: true })
    expect(buildReasons(sig)).toEqual([
      '✓ Nhận lỗi cụ thể', '✓ Xưng hô lễ phép', '~ Có quan tâm cảm xúc', '~ Hứa hẹn chung chung', '✗ Coi nhẹ chuyện', '✗ Chạm đúng điều người ta ghét',
    ])
  })
  it('mã chưa có chữ cũ (chỉ dùng ở chế độ v3) thì bỏ qua khi dựng chuỗi, không in "undefined"', () => {
    expect(reasonCodesToLegacyText(['TACTICAL_EMPATHY_HIGH', 'EXCUSE'])).toEqual([LEGACY_REASON_TEXT_VI.EXCUSE])
    // v3.0 W1: hai mã có thể xuất hiện ở chế độ cổ điển nên có chữ cũ cho ván lưu
    expect(reasonCodesToLegacyText(['ROBOTIC_TONE', 'PREMATURE_REPAIR'])).toHaveLength(2)
  })
})
