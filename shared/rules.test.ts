import { describe, expect, it } from 'vitest'
import { buildReasonCodes, computeDelta, getStatus, NO_SIGNALS, type Signals } from './game'
import {
  NO_APOLOGY_SIGNALS,
  EMAIL_PATIENCE,
  EMAIL_SCORING,
  FIRST_TURN_FLOOR,
  NO_DIFFICULT_TALK_SIGNALS,
  PATIENCE,
  REASON_DIFFICULTY,
  resolveTurn,
  type ApologySignals,
  type DifficultTalkSignals,
  type TurnInput,
} from './rules'

const apology = (s: Partial<ApologySignals>, rest: Partial<TurnInput> = {}): TurnInput => ({
  rubric: { goalType: 'apology', signals: { ...NO_APOLOGY_SIGNALS, ...s } },
  difficulty: 'medium',
  score: 30,
  turnsUsed: 0,
  mode: 'classic',
  patience: null,
  secretWishClaimed: false,
  safetyCrisis: false,
  ...rest,
})
const talk = (s: Partial<DifficultTalkSignals>, rest: Partial<TurnInput> = {}): TurnInput => ({
  ...apology({}, rest),
  rubric: { goalType: 'difficult_talk', signals: { ...NO_DIFFICULT_TALK_SIGNALS, ...s } },
})

// LCG có seed để sinh tín hiệu ngẫu nhiên mà vẫn tất định.
function lcg(seed: number) {
  let x = seed
  return () => (x = (x * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32
}

describe('R3 (F77): tin đầu của phòng tập không làm thua ngay', () => {
  const tooFar = { contempt: true, minimize: true, trigger: true }
  const ranked = { mode: 'ranked', patience: 10, score: 25, difficulty: 'hard' } as const

  it('tin đầu quá đáng: còn đúng mức sàn, chip cảnh cáo thay cho block, số trừ khớp điểm còn lại', () => {
    const out = resolveTurn(apology(tooFar, ranked))
    expect(out).toMatchObject({ status: 'playing', isBlocked: false, score: FIRST_TURN_FLOOR, delta: FIRST_TURN_FLOOR - 25 })
    expect(out.reasonCodes).toContain('LAST_WARNING')
    expect(out.reasonCodes).not.toContain('INSTANT_BLOCK')
  })

  it('tin đầu không quá đáng nhưng trừ hết điểm cũng chỉ bị cảnh cáo', () => {
    const out = resolveTurn(apology({ excuse: true, minimize: true, trigger: true }, ranked))
    expect(out).toMatchObject({ status: 'playing', score: FIRST_TURN_FLOOR })
    expect(out.reasonCodes).toContain('LAST_WARNING')
  })

  it('từ tin thứ hai, câu quá đáng vẫn bị block như cũ', () => {
    const out = resolveTurn(apology(tooFar, { ...ranked, turnsUsed: 1, score: FIRST_TURN_FLOOR }))
    expect(out).toMatchObject({ status: 'lost', isBlocked: true, score: 0 })
    expect(out.reasonCodes).toContain('INSTANT_BLOCK')
  })

  it('thư đầu quá đáng không rút cạn 3 lượt kiên nhẫn; nói chuyện khó và chế độ tự do cũng được cảnh cáo', () => {
    expect(resolveTurn(apology(tooFar, { ...ranked, channel: 'email', patience: EMAIL_PATIENCE.start }))).toMatchObject({ status: 'playing', patience: 1 })
    const attack = talk({ attackOrBlame: true, faceSaving: -1 }, { ...ranked, mode: 'unlimited', patience: null })
    expect(resolveTurn(attack)).toMatchObject({ status: 'playing', score: FIRST_TURN_FLOOR, patience: null })
  })

  it('câu dở vừa phải không bị gắn cảnh cáo; ván cổ điển vẫn block ngay tin đầu', () => {
    expect(resolveTurn(apology({ excuse: true }, ranked)).reasonCodes).not.toContain('LAST_WARNING')
    expect(resolveTurn(apology(tooFar))).toMatchObject({ status: 'lost', isBlocked: true })
  })
})

describe('tương thích v2: rubric xin lỗi, chế độ classic', () => {
  it('3 mức độ khó đầu trùng y v2', () => {
    expect(REASON_DIFFICULTY.easy).toMatchObject({ startScore: 40, gain: 1.1, pain: 0.8 })
    expect(REASON_DIFFICULTY.medium).toMatchObject({ startScore: 30, gain: 1, pain: 1 })
    expect(REASON_DIFFICULTY.hard).toMatchObject({ startScore: 25, gain: 0.85, pain: 1.3 })
  })

  it('500 bộ tín hiệu ngẫu nhiên: so v2 sau khi loại nhận lỗi giả (ngoài vùng khoá pha của mức khó)', () => {
    const r = lcg(42)
    const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
    for (let i = 0; i < 500; i++) {
      const sig: Signals = {
        responsibility: pick([0, 1, 2] as const),
        empathy: pick([0, 1, 2] as const),
        repair: pick([0, 1, 2] as const),
        respect: pick([-1, 0, 1] as const),
        excuse: r() < 0.3,
        minimize: r() < 0.3,
        contempt: false,
        repeat: r() < 0.2,
        trigger: r() < 0.2,
        secretWish: r() < 0.1,
      }
      const difficulty = pick(['easy', 'medium'] as const)
      const score = Math.floor(r() * 99) + 1
      const turnsUsed = Math.floor(r() * 10)
      const out = resolveTurn(apology(sig, { difficulty, score, turnsUsed }))
      // Chỉ phần nhận lỗi giả thay đổi so với v2. So cả 500 mẫu với tín hiệu đã hiệu chỉnh.
      const expected = sig.minimize && sig.respect === -1 ? { ...sig, responsibility: 0 as const } : sig
      expect(out.delta).toBe(computeDelta(expected, score, difficulty))
      expect(out.status).toBe(getStatus(out.score, turnsUsed + 1))
      expect(out.reasonCodes).toEqual(buildReasonCodes(expected))
    }
  })
})

describe('chống điểm cộng ảo', () => {
  it('ca 6: mỉa mai "ừ lỗi tao hết được chưa" có nhận lỗi giả: không cộng, delta âm, không có chip ✓', () => {
    const out = resolveTurn(apology({ contempt: true, responsibility: 2, respect: -1 }))
    expect(out.delta).toBeLessThan(0)
    expect(out.effective.signals).toMatchObject({ responsibility: 0 })
    expect(out.reasonCodes).not.toContain('RESPONSIBILITY_HIGH')
    expect(out.reasonCodes).toContain('CONTEMPT')
  })

  it('#30 ở v3: câu có nhận lỗi bị chấm nhầm khinh miệt + hỗn thì chỉ bị trừ, không block; không nhận lỗi gì thì vẫn block', () => {
    const misjudged = resolveTurn(apology({ contempt: true, respect: -1, responsibility: 2 }, { mode: 'ranked', patience: 10 }))
    expect(misjudged.isBlocked).toBe(false)
    expect(misjudged.status).toBe('playing')
    expect(misjudged.reasonCodes).not.toContain('INSTANT_BLOCK')
    expect(resolveTurn(apology({ contempt: true, trigger: true, repair: 1 })).isBlocked).toBe(false)
    const rude = resolveTurn(apology({ contempt: true, respect: -1, minimize: true }, { score: 40 }))
    expect(rude.isBlocked).toBe(true)
    expect(rude.status).toBe('lost')
  })

  it('văn mẫu (LLM hoặc code bắt được) bị trừ và chỉ được nửa điểm cộng', () => {
    const real = resolveTurn(apology({ responsibility: 2, empathy: 2, repair: 1 }, { score: 50 }))
    const byLlm = resolveTurn(apology({ responsibility: 2, empathy: 2, repair: 1, robotic: true }, { score: 50 }))
    const byCode = resolveTurn(apology({ responsibility: 2, empathy: 2, repair: 1 }, { score: 50, codeChecks: { isRobotic: true } }))
    expect(byLlm.delta).toBeLessThan(real.delta)
    expect(byCode.delta).toBe(byLlm.delta)
    expect(byCode.reasonCodes).toContain('ROBOTIC_TONE')
  })

  it('code phát hiện lặp ý thì tính là lặp dù LLM bỏ sót', () => {
    const out = resolveTurn(apology({ responsibility: 1 }, { codeChecks: { isRepeat: true } }))
    expect(out.reasonCodes).toContain('REPEAT')
  })
})

describe('khoá điều thầm mong bằng cờ', () => {
  it('ca 8: chạm lượt 2 rồi nhắc lại lượt 4 → chỉ cộng +12 một lần', () => {
    const first = resolveTurn(apology({ secretWish: true }, { score: 40 }))
    expect(first.delta).toBe(12)
    expect(first.secretWishClaimed).toBe(true)
    const again = resolveTurn(apology({ secretWish: true }, { score: first.score, secretWishClaimed: true }))
    expect(again.delta).toBe(0)
    expect(again.reasonCodes).not.toContain('SECRET_WISH_HIT')
    expect(again.secretWishClaimed).toBe(true)
  })
})

describe('khoá pha cảm xúc theo độ khó', () => {
  it('ca 9: boss ở điểm 25 vội hứa chuyển khoản khi chưa thấu cảm → PREMATURE_REPAIR, delta âm', () => {
    const out = resolveTurn(apology({ repair: 2, empathy: 0 }, { difficulty: 'boss', score: 25 }))
    expect(out.isPrematureRepair).toBe(true)
    expect(out.delta).toBeLessThan(0)
    expect(out.reasonCodes).toContain('PREMATURE_REPAIR')
    expect(out.reasonCodes).not.toContain('REPAIR_HIGH')
  })

  it('boss: có thấu cảm trước thì bù đắp vẫn được cộng', () => {
    const out = resolveTurn(apology({ repair: 2, empathy: 2 }, { difficulty: 'boss', score: 25 }))
    expect(out.isPrematureRepair).toBe(false)
    expect(out.delta).toBeGreaterThan(0)
  })

  it('boss: qua ngưỡng 40 thì không còn khoá pha', () => {
    expect(resolveTurn(apology({ repair: 2 }, { difficulty: 'boss', score: 45 })).isPrematureRepair).toBe(false)
  })

  it('hard: dưới 35 điểm, bù đắp chỉ còn nửa tác dụng nếu chưa thấu cảm', () => {
    const gated = resolveTurn(apology({ repair: 2 }, { difficulty: 'hard', score: 30 }))
    const open = resolveTurn(apology({ repair: 2, empathy: 1 }, { difficulty: 'hard', score: 30 }))
    // không khoá: 8; khoá còn 4 → 4 × 0.8 (độ tiếp nhận ở 30 điểm) × 0.85 = 2.72 → 3
    expect(gated.delta).toBe(3)
    expect(open.delta).toBeGreaterThan(gated.delta)
  })

  it('boss bắt đầu 20 điểm, nặng hơn hard', () => {
    expect(REASON_DIFFICULTY.boss).toMatchObject({ startScore: 20, gain: 0.75, pain: 1.4 })
  })
})

describe('rubric nói chuyện khó', () => {
  it('ca 10: giữ ranh giới lịch sự, không xin lỗi → được cộng, không bị phạt vì thiếu nhận lỗi', () => {
    const out = resolveTurn(talk({ clearBoundaryOrNeed: 2, faceSaving: 1, collaborativeQuestion: 1 }))
    expect(out.delta).toBeGreaterThan(0)
    expect(out.reasonCodes).toEqual(['CLEAR_BOUNDARY_HIGH', 'FACE_SAVING', 'COLLABORATIVE_QUESTION_PARTIAL'])
  })

  it('nhún nhường bỏ điều mình cần bị trừ, công kích thì triệt tiêu điểm thấu cảm', () => {
    expect(resolveTurn(talk({ peoplePleasing: true })).delta).toBeLessThan(0)
    const attack = resolveTurn(talk({ attackOrBlame: true, tacticalEmpathy: 2 }))
    expect(attack.effective.signals).toMatchObject({ tacticalEmpathy: 0 })
    expect(attack.delta).toBeLessThan(0)
  })

  it('công kích + làm mất mặt mà không nói điều mình cần → bị block', () => {
    const out = resolveTurn(talk({ attackOrBlame: true, faceSaving: -1 }, { score: 40 }))
    expect(out.isBlocked).toBe(true)
    expect(out.status).toBe('lost')
    expect(out.reasonCodes.at(-1)).toBe('INSTANT_BLOCK')
  })
})

describe('chế độ lượt', () => {
  it('ranked: mỗi lượt tụt 1 kiên nhẫn, lặp/mỉa mai/chạm điều ghét tụt thêm tối đa 2', () => {
    expect(resolveTurn(apology({ responsibility: 1 }, { mode: 'ranked', patience: 10 })).patience).toBe(9)
    expect(resolveTurn(apology({ repeat: true, trigger: true, contempt: true }, { mode: 'ranked', patience: 10, score: 80 })).patience).toBe(7)
  })

  it('ranked: nói trúng (delta >= 15) hoặc chạm điều thầm mong được gia hạn, không vượt trần', () => {
    const strong = resolveTurn(apology({ responsibility: 2, empathy: 2, repair: 2 }, { mode: 'ranked', patience: PATIENCE.max, score: 80 }))
    expect(strong.delta).toBeGreaterThanOrEqual(15)
    expect(strong.patience).toBe(PATIENCE.max)
  })

  it('ranked: hết kiên nhẫn mà chưa thắng thì thua', () => {
    expect(resolveTurn(apology({ responsibility: 1 }, { mode: 'ranked', patience: 1, score: 50, turnsUsed: 9 })).status).toBe('lost')
  })

  it('unlimited: lượt thứ 50 vẫn chơi tiếp, không có kiên nhẫn', () => {
    const out = resolveTurn(apology({ responsibility: 1 }, { mode: 'unlimited', turnsUsed: 49, score: 50 }))
    expect(out.status).toBe('playing')
    expect(out.patience).toBeNull()
  })
})

describe('chặn khủng hoảng', () => {
  it('ca 21: safetyCrisis → dừng nhập vai, không chấm, không trừ lượt, giữ nguyên trạng thái', () => {
    const out = resolveTurn(apology({ responsibility: 2, secretWish: true }, { safetyCrisis: true, mode: 'ranked', patience: 5, score: 33 }))
    expect(out).toMatchObject({ status: 'halted_safety', delta: 0, score: 33, patience: 5, secretWishClaimed: false })
    expect(out.reasonCodes).toEqual(['SAFETY_CRISIS'])
  })
})

describe('kẹp delta', () => {
  it('chat kẹp ±30; email được nới (maxDelta)', () => {
    const big = { responsibility: 2, empathy: 2, repair: 2, respect: 1, secretWish: true } as const
    expect(resolveTurn(apology(big, { score: 80 })).delta).toBe(30)
    expect(resolveTurn(apology(big, { score: 80, maxDelta: 60 })).delta).toBeGreaterThan(30)
  })

  it('không bao giờ ra NaN hay vượt 0..100', () => {
    const out = resolveTurn(apology({ ...NO_SIGNALS }, { score: 100 }))
    expect(out.score).toBeLessThanOrEqual(100)
    expect(Number.isFinite(out.delta)).toBe(true)
  })
})

describe('kênh email (W3, F56)', () => {
  const PERFECT = { responsibility: 2, empathy: 2, repair: 2, respect: 1 } as const
  const email = (s: Partial<ApologySignals>, rest: Partial<TurnInput> = {}) =>
    apology(s, { channel: 'email', mode: 'ranked', patience: EMAIL_PATIENCE.start, ...rest })

  it('ca 19: thư xin lỗi hoàn hảo có tiêu đề rõ ở mức vừa: thư 1 lên 75, thư 2 thắng', () => {
    const first = resolveTurn(email(PERFECT, { codeChecks: { subject: 'clear' } }))
    expect(first).toMatchObject({ delta: 45, score: 75, status: 'playing', patience: 2 })
    expect(first.reasonCodes).toEqual(['RESPONSIBILITY_HIGH', 'EMPATHY_HIGH', 'REPAIR_HIGH', 'RESPECT_HIGH', 'EMAIL_SUBJECT_CLEAR'])
    const second = resolveTurn(email(PERFECT, { score: first.score, turnsUsed: 1, patience: first.patience, codeChecks: { subject: 'clear' } }))
    expect(second.score).toBe(100)
    expect(second.status).toBe('won')
  })

  it('cùng tín hiệu, chat vẫn kẹp ±30 và không cộng điểm tiêu đề', () => {
    const chat = resolveTurn(apology(PERFECT))
    expect(chat.delta).toBe(Math.round(24 * 0.8))
    expect(chat.reasonCodes).not.toContain('EMAIL_SUBJECT_CLEAR')
  })

  it('phần cộng ×2.5, phần trừ ×1.5, trần mỗi thư 45', () => {
    // nhận lỗi cụ thể (8) ở điểm 50 (tiếp nhận 0.8): chat 6, email 16
    expect(resolveTurn(apology({ responsibility: 2 }, { score: 50 })).delta).toBe(6)
    expect(resolveTurn(email({ responsibility: 2 }, { score: 50 })).delta).toBe(Math.round(8 * 0.8 * EMAIL_SCORING.gain))
    // coi nhẹ (-10): chat -10, email -15
    expect(resolveTurn(email({ minimize: true }, { score: 50 })).delta).toBe(-10 * EMAIL_SCORING.pain)
    const huge = resolveTurn(email({ ...PERFECT, secretWish: true }, { score: 80 }))
    expect(huge.delta).toBe(EMAIL_SCORING.maxDelta)
  })

  it('tiêu đề rõ +2 (EMAIL_SUBJECT_CLEAR), thiếu −3 (EMAIL_NO_SUBJECT), mã đứng đúng nhóm tốt/xấu', () => {
    const base = resolveTurn(email({ responsibility: 1 }, { score: 50 })).delta
    const clear = resolveTurn(email({ responsibility: 1 }, { score: 50, codeChecks: { subject: 'clear' } }))
    const missing = resolveTurn(email({ responsibility: 1, excuse: true }, { score: 50, codeChecks: { subject: 'missing' } }))
    expect(clear.delta).toBe(base + EMAIL_SCORING.subjectClear)
    expect(clear.reasonCodes).toEqual(['EMAIL_SUBJECT_CLEAR', 'RESPONSIBILITY_PARTIAL'])
    expect(missing.reasonCodes).toEqual(['RESPONSIBILITY_PARTIAL', 'EXCUSE', 'EMAIL_NO_SUBJECT'])
    const noSubject = resolveTurn(email({}, { score: 50, codeChecks: { subject: 'missing' } }))
    expect(noSubject.delta).toBe(EMAIL_SCORING.subjectMissing)
  })

  it('ranked: mỗi thư trừ 1 kiên nhẫn, thư hay không được gia hạn, hết 3 thư thì thua', () => {
    const strong = resolveTurn(email(PERFECT, { score: 40 }))
    expect(strong.delta).toBeGreaterThanOrEqual(PATIENCE.strongTurnDelta)
    expect(strong.patience).toBe(EMAIL_PATIENCE.start - 1)
    expect(resolveTurn(email({ contempt: true, trigger: true }, { score: 90, turnsUsed: 1 })).patience).toBe(0)
    // R3 (F77): thư đầu tệ tới mấy cũng còn một cơ hội, dù điểm đang cao
    const first = resolveTurn(email({ contempt: true, trigger: true }, { score: 90 }))
    expect(first).toMatchObject({ patience: 1, status: 'playing' })
    expect(first.reasonCodes).toContain('LAST_WARNING')
    const third = resolveTurn(email({ responsibility: 1 }, { score: 40, patience: 1, turnsUsed: 2 }))
    expect(third).toMatchObject({ patience: 0, status: 'lost' })
  })

  it('email Tự do: không có kiên nhẫn', () => {
    expect(resolveTurn(email({ responsibility: 1 }, { mode: 'unlimited', patience: null })).patience).toBeNull()
  })

  it('rubric nói chuyện khó cũng nhân theo kênh email', () => {
    const chat = resolveTurn(talk({ clearBoundaryOrNeed: 2 }, { score: 50 })).delta
    const mail = resolveTurn(talk({ clearBoundaryOrNeed: 2 }, { score: 50, channel: 'email' })).delta
    expect(mail).toBe(Math.round(8 * 0.8 * EMAIL_SCORING.gain))
    expect(chat).toBe(Math.round(8 * 0.8))
  })
})

it('coi nhẹ kèm hỗn không được cộng nhận lỗi, từng dấu hiệu riêng thì giữ', () => {
  for (const [minimize, respect, responsibility] of [[true, -1, 0], [true, 0, 2], [false, -1, 2]] as const) {
    const out = resolveTurn(apology({ responsibility: 2, minimize, respect }))
    expect(out.effective.signals).toMatchObject({ responsibility })
    expect(out.reasonCodes.includes('RESPONSIBILITY_HIGH')).toBe(responsibility === 2)
  }
})

describe('V3 chỉ thưởng đóng góp mới', () => {
  it.each(['ranked', 'unlimited'] as const)('tin lặp không tích điểm, gia hạn hay ăn thưởng bí mật ở %s', (mode) => {
    const out = resolveTurn(apology(
      { responsibility: 2, empathy: 2, repair: 2, respect: 1, secretWish: true },
      { mode, patience: 8, score: 97, codeChecks: { isRepeat: true } },
    ))
    expect(out.delta).toBeLessThanOrEqual(0)
    expect(out.status).toBe('playing')
    expect(out.secretWishClaimed).toBe(false)
    expect(out.reasonCodes).toEqual(['REPEAT'])
    if (mode === 'ranked') expect(out.patience).toBe(6)
  })
})

it('nhắc lại giới hạn lịch sự không mất điểm, cũng không lấy điểm từ tiêu đề hoặc lời hứa', () => {
  const input = talk(
    { repeat: true, tacticalEmpathy: 2, clearBoundaryOrNeed: 2, collaborativeQuestion: 2, faceSaving: 1, secretWish: true },
    { mode: 'ranked', channel: 'email', patience: 3, codeChecks: { subject: 'clear' } },
  )
  expect(resolveTurn(input)).toMatchObject({ delta: 0, patience: 2, reasonCodes: ['REPEAT'], secretWishClaimed: false })
  expect(resolveTurn({ ...input, channel: 'chat', codeChecks: {} })).toMatchObject({ delta: 0, reasonCodes: ['REPEAT'] })
  expect(resolveTurn(apology({ repeat: true, empathy: 2, repair: 2 }, { mode: 'ranked', channel: 'email', codeChecks: { subject: 'clear' } })).delta).toBeLessThan(0)
})

describe('resolveTurn: lớp gác mỉa mai bằng code (R1, F72)', () => {
  const PERFECT_APOLOGY = { responsibility: 2, empathy: 2, repair: 2, respect: 1 } as const
  const withGuard = (input: TurnInput, sarcasm: 'sarcasm' | 'contempt' | 'fake_apology') => ({
    ...input,
    codeChecks: { ...input.codeChecks, sarcasm },
  })

  it('giám khảo bỏ sót mỉa mai (cho nhận lỗi 2): code gắn contempt → không cộng gì, mã CONTEMPT, delta âm, không block', () => {
    const judge = resolveTurn(apology(PERFECT_APOLOGY))
    const out = resolveTurn(withGuard(apology(PERFECT_APOLOGY), 'contempt'))
    expect(judge.delta).toBeGreaterThan(0)
    expect(out.delta).toBeLessThan(0)
    expect(out.reasonCodes).toContain('CONTEMPT')
    expect(out.reasonCodes.some((c) => c.startsWith('RESPONSIBILITY'))).toBe(false)
    expect(out.isBlocked).toBe(false)
  })

  it('giám khảo đã gắn contempt: kết quả y hệt khi không có lớp gác (cả ba loại)', () => {
    const judged = apology({ responsibility: 2, contempt: true, minimize: true })
    for (const kind of ['sarcasm', 'contempt', 'fake_apology'] as const) {
      expect(resolveTurn(withGuard(judged, kind))).toEqual(resolveTurn(judged))
    }
  })

  it('xin lỗi giả: nhận lỗi về 0, thêm MINIMIZE; thấu hiểu và bù đắp giám khảo cho vẫn giữ', () => {
    const out = resolveTurn(withGuard(apology(PERFECT_APOLOGY), 'fake_apology'))
    expect(out.reasonCodes).toContain('MINIMIZE')
    expect(out.reasonCodes).toContain('EMPATHY_HIGH')
    expect(out.reasonCodes.some((c) => c.startsWith('RESPONSIBILITY'))).toBe(false)
    expect(out.delta).toBeLessThan(resolveTurn(apology(PERFECT_APOLOGY)).delta)
  })

  it('nói chuyện khó: mỉa mai → ATTACK_OR_BLAME (xoá thấu hiểu, câu hỏi chung), xin lỗi giả → DEFENSIVE_EXCUSE', () => {
    const good = talk({ tacticalEmpathy: 2, clearBoundaryOrNeed: 2, collaborativeQuestion: 2, faceSaving: 1 })
    const attack = resolveTurn(withGuard(good, 'sarcasm'))
    expect(attack.reasonCodes).toContain('ATTACK_OR_BLAME')
    expect(attack.reasonCodes.some((c) => c.startsWith('TACTICAL_EMPATHY'))).toBe(false)
    expect(attack.isBlocked).toBe(false)
    expect(resolveTurn(withGuard(good, 'fake_apology')).reasonCodes).toContain('DEFENSIVE_EXCUSE')
  })

  it('không bao giờ nâng điểm và không tự nó làm thua ngay: mọi tổ hợp tín hiệu × độ khó × điểm × kênh × loại', () => {
    const levels = [0, 1, 2] as const
    let checked = 0
    for (const responsibility of levels)
      for (const empathy of levels)
        for (const repair of levels)
          for (const respect of [-1, 0, 1] as const)
            for (const contempt of [false, true])
              for (const minimize of [false, true])
                for (const difficulty of ['easy', 'medium', 'hard', 'boss'] as const)
                  for (const score of [10, 35, 60, 85])
                    for (const channel of ['chat', 'email'] as const)
                      for (const kind of ['sarcasm', 'contempt', 'fake_apology'] as const) {
                        const input = apology(
                          { responsibility, empathy, repair, respect, contempt, minimize, trigger: respect === -1 && empathy === 0 },
                          { difficulty, score, channel, mode: 'ranked', patience: 5 },
                        )
                        const judge = resolveTurn(input)
                        const out = resolveTurn(withGuard(input, kind))
                        expect(out.delta).toBeLessThanOrEqual(judge.delta)
                        if (out.isBlocked) expect(judge.isBlocked).toBe(true)
                        checked++
                      }
    expect(checked).toBeGreaterThan(10_000)
  })

  it('khủng hoảng: lớp gác không đụng tới (vẫn dừng nhập vai, không chấm)', () => {
    const out = resolveTurn(withGuard({ ...apology(PERFECT_APOLOGY), safetyCrisis: true }, 'contempt'))
    expect(out.status).toBe('halted_safety')
    expect(out.reasonCodes).toEqual(['SAFETY_CRISIS'])
  })
})

describe('luật lặp (F43) và lớp gác mỉa mai (F72) cùng lúc', () => {
  it.each(['sarcasm', 'contempt', 'fake_apology'] as const)('tin lặp bị gác %s: không được cộng, không tự thua ngay, không nhẹ hơn giám khảo', (sarcasm) => {
    for (const isRepeat of [false, true]) {
      for (const input of [
        apology({ responsibility: 2, empathy: 2, repair: 2, respect: 1 }, { mode: 'ranked', patience: 5, codeChecks: { isRepeat } }),
        talk({ tacticalEmpathy: 2, clearBoundaryOrNeed: 2, collaborativeQuestion: 2 }, { mode: 'ranked', patience: 5, codeChecks: { isRepeat } }),
      ]) {
        const judge = resolveTurn(input)
        const out = resolveTurn({ ...input, codeChecks: { isRepeat, sarcasm } })
        expect(out.delta).toBeLessThanOrEqual(judge.delta)
        expect(out.isBlocked).toBe(false)
        if (isRepeat) expect(out.delta).toBeLessThanOrEqual(0)
      }
    }
  })
})
