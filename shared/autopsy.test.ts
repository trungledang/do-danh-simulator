import { describe, expect, it } from 'vitest'
import { AUTOPSY_LIMITS } from './contract'
import { fallbackKeyLesson, fallbackWhy, isPsychPrinciple, principleForCodes, PSYCH_PRINCIPLES, verdictForDelta } from './autopsy'

// Phần code của Phòng phân tích tâm lý (W4, F61): verdict từ delta, nguyên lý suy từ mã lý do, câu dự phòng.

describe('verdictForDelta', () => {
  it('≥ 8 là tốt, ≤ −5 là tệ, còn lại là vừa (cùng ngưỡng với /api/presend)', () => {
    expect([30, 8, 7, 0, -4, -5, -30].map(verdictForDelta)).toEqual(['good', 'good', 'mixed', 'mixed', 'mixed', 'bad', 'bad'])
  })
})

describe('principleForCodes', () => {
  it('mỗi họ mã về đúng nguyên lý', () => {
    expect(principleForCodes(['EXCUSE'], 'apology', 'vi')).toBe('lewicki')
    expect(principleForCodes(['PREMATURE_REPAIR'], 'difficult_talk', 'vi')).toBe('lewicki')
    expect(principleForCodes(['CONTEMPT'], 'apology', 'vi')).toBe('gottman')
    expect(principleForCodes(['ATTACK_OR_BLAME'], 'difficult_talk', 'en')).toBe('gottman')
    expect(principleForCodes(['TACTICAL_EMPATHY_HIGH'], 'difficult_talk', 'en')).toBe('voss')
    expect(principleForCodes(['EMPATHY_PARTIAL'], 'apology', 'vi')).toBe('voss')
    expect(principleForCodes(['CLEAR_BOUNDARY_PARTIAL'], 'difficult_talk', 'vi')).toBe('nvc')
    expect(principleForCodes(['PEOPLE_PLEASING'], 'difficult_talk', 'en')).toBe('nvc')
    expect(principleForCodes(['ROBOTIC_TONE'], 'apology', 'vi')).toBe('irp')
    expect(principleForCodes(['REPEAT'], 'apology', 'en')).toBe('irp')
  })

  it('mã trừ điểm giải thích trước mã cộng điểm, mã cộng điểm trước mã "chưa đủ"; cùng mức thì theo thứ tự', () => {
    expect(principleForCodes(['RESPONSIBILITY_HIGH', 'EMPATHY_HIGH', 'CONTEMPT'], 'apology', 'vi')).toBe('gottman')
    expect(principleForCodes(['EMPATHY_PARTIAL', 'REPAIR_HIGH'], 'apology', 'vi')).toBe('lewicki')
    expect(principleForCodes(['EMPATHY_HIGH', 'REPAIR_HIGH'], 'apology', 'vi')).toBe('voss')
  })

  it('thể diện, xưng hô: face_vi khi nhắn tiếng Việt; tiếng Anh thì câu xúc phạm là Gottman, câu giữ thể diện bỏ qua', () => {
    expect(principleForCodes(['RESPECT_HIGH'], 'apology', 'vi')).toBe('face_vi')
    expect(principleForCodes(['DISRESPECT'], 'apology', 'vi')).toBe('face_vi')
    expect(principleForCodes(['FACE_THREAT'], 'difficult_talk', 'vi')).toBe('face_vi')
    expect(principleForCodes(['DISRESPECT'], 'apology', 'en')).toBe('gottman')
    expect(principleForCodes(['RESPECT_HIGH', 'REPAIR_PARTIAL'], 'apology', 'en')).toBe('lewicki')
    expect(principleForCodes(['FACE_SAVING'], 'difficult_talk', 'en')).toBe('voss')
  })

  it('không có mã nào khớp (rỗng, điều thầm mong, an toàn, tiêu đề email): xin lỗi → lewicki, nói chuyện khó → voss', () => {
    expect(principleForCodes([], 'apology', 'vi')).toBe('lewicki')
    expect(principleForCodes([], 'difficult_talk', 'en')).toBe('voss')
    expect(principleForCodes(['SECRET_WISH_HIT', 'SAFETY_CRISIS', 'EMAIL_SUBJECT_CLEAR', 'EMAIL_NO_SUBJECT', 'TRIGGER'], 'apology', 'vi')).toBe('lewicki')
  })
})

describe('câu dự phòng', () => {
  it('mỗi nguyên lý có câu "vì sao" và bài học VI/EN, không rỗng, trong giới hạn', () => {
    for (const lang of ['vi', 'en'] as const) {
      for (const p of PSYCH_PRINCIPLES) {
        const why = fallbackWhy(p, lang)
        expect(why.length).toBeGreaterThan(20)
        expect([...why].length).toBeLessThanOrEqual(AUTOPSY_LIMITS.why)
        const lesson = fallbackKeyLesson([{ verdict: 'bad', principle: p }], 'apology', lang)
        expect([...lesson].length).toBeLessThanOrEqual(AUTOPSY_LIMITS.keyLesson)
      }
    }
    expect(fallbackWhy('voss', 'en')).not.toMatch(/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễđ]/)
  })

  it('bài học dự phòng theo tin tệ nhất (tệ → vừa → tốt), không có tin thì theo mục tiêu', () => {
    const turns = [
      { verdict: 'good' as const, principle: 'voss' as const },
      { verdict: 'mixed' as const, principle: 'irp' as const },
      { verdict: 'bad' as const, principle: 'gottman' as const },
    ]
    expect(fallbackKeyLesson(turns, 'apology', 'vi')).toBe(fallbackKeyLesson([turns[2]], 'apology', 'vi'))
    expect(fallbackKeyLesson(turns.slice(0, 2), 'apology', 'vi')).toBe(fallbackKeyLesson([turns[1]], 'apology', 'vi'))
    expect(fallbackKeyLesson([], 'difficult_talk', 'en')).toBe(fallbackKeyLesson([{ verdict: 'bad', principle: 'voss' }], 'apology', 'en'))
  })

  it('isPsychPrinciple chỉ nhận 6 giá trị', () => {
    expect(PSYCH_PRINCIPLES.every(isPsychPrinciple)).toBe(true)
    expect(['', 'Lewicki', 'freud', null, 1].some(isPsychPrinciple)).toBe(false)
  })
})
