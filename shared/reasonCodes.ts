// Mã lý do được/mất điểm (v3.0 W0, blueprint §5 tầng 4). Backend chỉ trả MÃ, frontend tự đổi ra chữ theo uiLang
// (src/i18n). Test backend so mã, nên đổi câu chữ hiển thị không làm gãy test.
// BẤT BIẾN: chỉ thêm mã mới vào cuối, không đổi tên hay xoá mã đã phát hành (ván đã lưu và FE cũ còn dùng).

export const REASON_CODES = [
  // Rubric apology (v1/v2)
  'SECRET_WISH_HIT',
  'RESPONSIBILITY_HIGH',
  'RESPONSIBILITY_PARTIAL',
  'EMPATHY_HIGH',
  'EMPATHY_PARTIAL',
  'REPAIR_HIGH',
  'REPAIR_PARTIAL',
  'RESPECT_HIGH',
  'DISRESPECT',
  'EXCUSE',
  'MINIMIZE',
  'CONTEMPT',
  'REPEAT',
  'TRIGGER',
  'INSTANT_BLOCK',
  // v3.0: dành sẵn cho W1 (Dual Rubric, robotic, Stage Gate, an toàn). Chưa có luật nào trả các mã này ở W0.
  'ROBOTIC_TONE',
  'PREMATURE_REPAIR',
  'TACTICAL_EMPATHY_HIGH',
  'TACTICAL_EMPATHY_PARTIAL',
  'CLEAR_BOUNDARY_HIGH',
  'CLEAR_BOUNDARY_PARTIAL',
  'COLLABORATIVE_QUESTION_HIGH',
  'COLLABORATIVE_QUESTION_PARTIAL',
  'FACE_SAVING',
  'FACE_THREAT',
  'ATTACK_OR_BLAME',
  'DEFENSIVE_EXCUSE',
  'PEOPLE_PLEASING',
  'SAFETY_CRISIS',
  // v3.0 W3: kênh email
  'EMAIL_SUBJECT_CLEAR',
  'EMAIL_NO_SUBJECT',
  // R3 (F77): tin đầu quá đáng, còn đúng một cơ hội
  'LAST_WARNING',
] as const

export type ReasonCode = (typeof REASON_CODES)[number]

/** good = cộng điểm, neutral = có nhưng chưa đủ, bad = trừ điểm, wish = chạm điều thầm mong, safety = dừng nhập vai */
export type ReasonCodeTone = 'good' | 'neutral' | 'bad' | 'wish' | 'safety'

export const REASON_CODE_TONE: Readonly<Record<ReasonCode, ReasonCodeTone>> = Object.freeze({
  SECRET_WISH_HIT: 'wish',
  RESPONSIBILITY_HIGH: 'good',
  RESPONSIBILITY_PARTIAL: 'neutral',
  EMPATHY_HIGH: 'good',
  EMPATHY_PARTIAL: 'neutral',
  REPAIR_HIGH: 'good',
  REPAIR_PARTIAL: 'neutral',
  RESPECT_HIGH: 'good',
  DISRESPECT: 'bad',
  EXCUSE: 'bad',
  MINIMIZE: 'bad',
  CONTEMPT: 'bad',
  REPEAT: 'bad',
  TRIGGER: 'bad',
  INSTANT_BLOCK: 'bad',
  ROBOTIC_TONE: 'bad',
  PREMATURE_REPAIR: 'bad',
  TACTICAL_EMPATHY_HIGH: 'good',
  TACTICAL_EMPATHY_PARTIAL: 'neutral',
  CLEAR_BOUNDARY_HIGH: 'good',
  CLEAR_BOUNDARY_PARTIAL: 'neutral',
  COLLABORATIVE_QUESTION_HIGH: 'good',
  COLLABORATIVE_QUESTION_PARTIAL: 'neutral',
  FACE_SAVING: 'good',
  FACE_THREAT: 'bad',
  ATTACK_OR_BLAME: 'bad',
  DEFENSIVE_EXCUSE: 'bad',
  PEOPLE_PLEASING: 'bad',
  SAFETY_CRISIS: 'safety',
  EMAIL_SUBJECT_CLEAR: 'good',
  EMAIL_NO_SUBJECT: 'bad',
  LAST_WARNING: 'bad',
})

export function isReasonCode(v: unknown): v is ReasonCode {
  return typeof v === 'string' && (REASON_CODES as readonly string[]).includes(v)
}

/** Dữ liệu cũ hoặc từ nơi khác: giữ mã hợp lệ, bỏ mã lạ, không throw. */
export function parseReasonCodes(v: unknown): ReasonCode[] {
  return Array.isArray(v) ? v.filter(isReasonCode) : []
}
