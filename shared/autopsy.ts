// Phòng phân tích tâm lý sau trận (v3.0 W4, F61, blueprint §6.5). Hàm thuần, dùng chung FE và BE.
// CODE quyết định đánh giá từng tin (từ delta đã chấm) và nguyên lý dự phòng (từ mã lý do); AI chỉ giải thích và viết lại.
import type { AutopsyVerdict, ChatLang, PsychPrinciple, RehearsalGoal } from './contract'
import { REASON_CODE_TONE, type ReasonCode, type ReasonCodeTone } from './reasonCodes'

export const PSYCH_PRINCIPLES: readonly PsychPrinciple[] = Object.freeze(['lewicki', 'gottman', 'voss', 'irp', 'nvc', 'face_vi'])
export const AUTOPSY_VERDICTS: readonly AutopsyVerdict[] = Object.freeze(['good', 'mixed', 'bad'])

export const isPsychPrinciple = (v: unknown): v is PsychPrinciple => typeof v === 'string' && (PSYCH_PRINCIPLES as readonly string[]).includes(v)
export const isAutopsyVerdict = (v: unknown): v is AutopsyVerdict => typeof v === 'string' && (AUTOPSY_VERDICTS as readonly string[]).includes(v)

/** Cùng ngưỡng với /api/presend: +8 ≈ nhận lỗi cụ thể kèm thấu hiểu một phần, −5 ≈ một lỗi nhẹ. */
export const AUTOPSY_VERDICT_THRESHOLDS = Object.freeze({ good: 8, bad: -5 })

export function verdictForDelta(delta: number): AutopsyVerdict {
  if (delta >= AUTOPSY_VERDICT_THRESHOLDS.good) return 'good'
  if (delta <= AUTOPSY_VERDICT_THRESHOLDS.bad) return 'bad'
  return 'mixed'
}

const CODE_PRINCIPLE: Partial<Record<ReasonCode, PsychPrinciple>> = {
  // Lewicki: 6 phần của lời xin lỗi (nhận trách nhiệm, đề nghị bù đắp; viện cớ, coi nhẹ làm hỏng)
  EXCUSE: 'lewicki',
  MINIMIZE: 'lewicki',
  RESPONSIBILITY_HIGH: 'lewicki',
  RESPONSIBILITY_PARTIAL: 'lewicki',
  REPAIR_HIGH: 'lewicki',
  REPAIR_PARTIAL: 'lewicki',
  PREMATURE_REPAIR: 'lewicki',
  // Gottman: bốn kỵ sĩ (chỉ trích, khinh miệt, phòng thủ, im lặng)
  CONTEMPT: 'gottman',
  DEFENSIVE_EXCUSE: 'gottman',
  ATTACK_OR_BLAME: 'gottman',
  INSTANT_BLOCK: 'gottman',
  // Chris Voss: gọi tên cảm xúc, câu hỏi mở
  TACTICAL_EMPATHY_HIGH: 'voss',
  TACTICAL_EMPATHY_PARTIAL: 'voss',
  COLLABORATIVE_QUESTION_HIGH: 'voss',
  COLLABORATIVE_QUESTION_PARTIAL: 'voss',
  EMPATHY_HIGH: 'voss',
  EMPATHY_PARTIAL: 'voss',
  // NVC: nói rõ nhu cầu và ranh giới, không chiều lòng đến mất mình
  CLEAR_BOUNDARY_HIGH: 'nvc',
  CLEAR_BOUNDARY_PARTIAL: 'nvc',
  PEOPLE_PLEASING: 'nvc',
  // IRP: câu rập khuôn, lặp lại không chạm tới lợi ích thật
  ROBOTIC_TONE: 'irp',
  REPEAT: 'irp',
}

/** Thể diện, xưng hô: face_vi khi nhắn tiếng Việt. Tiếng Anh: câu xúc phạm thể diện là chỉ trích kiểu Gottman, câu giữ thể diện không có nguyên lý riêng. */
const FACE_CODES: Partial<Record<ReasonCode, Record<ChatLang, PsychPrinciple | null>>> = {
  RESPECT_HIGH: { vi: 'face_vi', en: null },
  FACE_SAVING: { vi: 'face_vi', en: null },
  DISRESPECT: { vi: 'face_vi', en: 'gottman' },
  FACE_THREAT: { vi: 'face_vi', en: 'gottman' },
}

/** Mã nặng nhất giải thích trước: câu làm hỏng chuyện đáng học nhất, rồi tới điều làm tốt, cuối cùng là điều mới làm được một nửa. */
const TONE_ORDER: readonly ReasonCodeTone[] = ['bad', 'good', 'neutral']

const principleOf = (code: ReasonCode, chatLang: ChatLang): PsychPrinciple | null =>
  FACE_CODES[code] ? FACE_CODES[code][chatLang] : (CODE_PRINCIPLE[code] ?? null)

/**
 * Nguyên lý dự phòng khi AI không trả nguyên lý hợp lệ: mã đầu tiên có nguyên lý, xét theo mức nặng của mã
 * (trừ điểm → cộng điểm → chưa đủ; cùng mức thì theo thứ tự trong mảng). Không có mã nào khớp: xin lỗi → lewicki,
 * nói chuyện khó → voss.
 */
export function principleForCodes(codes: readonly ReasonCode[], goalType: RehearsalGoal, chatLang: ChatLang): PsychPrinciple {
  for (const tone of TONE_ORDER) {
    for (const code of codes) {
      if (REASON_CODE_TONE[code] !== tone) continue
      const p = principleOf(code, chatLang)
      if (p) return p
    }
  }
  return goalType === 'difficult_talk' ? 'voss' : 'lewicki'
}

const FALLBACK_WHY: Readonly<Record<ChatLang, Record<PsychPrinciple, string>>> = Object.freeze({
  vi: {
    lewicki: 'Theo Lewicki, lời xin lỗi có sức nặng khi nhận trách nhiệm cụ thể và đề nghị bù đắp; viện cớ hay coi nhẹ khiến người kia thấy mình chưa được hiểu.',
    gottman: 'Theo Gottman, chỉ trích, khinh miệt và phòng thủ làm người kia ngập cảm xúc rồi đóng lại; nhận phần mình bằng giọng bình tĩnh giữ cuộc nói chuyện mở.',
    voss: 'Theo Chris Voss, gọi đúng tên cảm xúc của người kia và hỏi câu mở giúp họ thấy được lắng nghe, nên bớt phòng thủ.',
    irp: 'Theo khung IRP, câu chạm tới điều cả hai thật sự cần làm dịu xung đột; câu rập khuôn hay lặp lại không chạm tới điều đó nên mất trọng lượng.',
    nvc: 'Theo NVC, nói rõ điều mình thấy, cảm thấy và cần rồi đưa một đề nghị cụ thể giữ được ranh giới mà không làm người kia thấy bị tấn công.',
    face_vi: 'Trong giao tiếp Việt, xưng hô và lời lẽ giữ thể diện cho người kia quyết định họ có chịu nghe tiếp hay không.',
  },
  en: {
    lewicki: 'Per Lewicki, an apology lands when it owns something specific and offers repair; excuses or minimising make the other person feel unheard.',
    gottman: 'Per Gottman, criticism, contempt and defensiveness flood the other person and shut them down; owning your part calmly keeps the talk open.',
    voss: 'Per Chris Voss, naming the other person’s feeling and asking an open question makes them feel heard, so they lower their guard.',
    irp: 'In the IRP frame, speaking to what both of you actually need de-escalates; template or repeated lines miss that and lose weight.',
    nvc: 'Per NVC, stating what you saw, felt and need, then making one concrete request, holds a boundary without the other person feeling attacked.',
    face_vi: 'In Vietnamese culture, forms of address and face-saving wording decide whether the other person keeps listening.',
  },
})

const FALLBACK_LESSON: Readonly<Record<ChatLang, Record<PsychPrinciple, string>>> = Object.freeze({
  vi: {
    lewicki: 'Nhận đúng lỗi cụ thể của mình và nói mình sẽ bù đắp thế nào, đừng kèm lý do.',
    gottman: 'Bỏ câu đổ lỗi và phòng thủ; nhận phần mình trước, chuyện của người kia nói sau.',
    voss: 'Gọi tên cảm xúc của người kia trước khi giải thích, rồi hỏi một câu mở.',
    irp: 'Nói bằng lời của chính mình về điều cả hai cần, đừng lặp lại hay dùng câu mẫu.',
    nvc: 'Nói rõ điều mình cần và một đề nghị cụ thể, không chiều theo đến mất mình.',
    face_vi: 'Giữ xưng hô đúng mực và lời lẽ giữ thể diện cho người kia.',
  },
  en: {
    lewicki: 'Own the specific thing you did and say how you will make it right, with no excuses attached.',
    gottman: 'Drop blame and defensiveness; own your part first, their part can come later.',
    voss: 'Name their feeling before you explain, then ask one open question.',
    irp: 'Speak in your own words about what you both need; avoid repeating yourself or template lines.',
    nvc: 'Say clearly what you need and make one concrete request, without people-pleasing.',
    face_vi: 'Keep a respectful register and let the other person save face.',
  },
})

/** Câu "vì sao" dự phòng (AI lỗi hoặc bỏ trống), ≤ AUTOPSY_LIMITS.why. */
export const fallbackWhy = (principle: PsychPrinciple, lang: ChatLang): string => FALLBACK_WHY[lang][principle]

/** Bài học chính dự phòng, theo nguyên lý của tin tệ nhất (tệ → vừa → tốt, tin sớm trước); ≤ AUTOPSY_LIMITS.keyLesson. */
export function fallbackKeyLesson(turns: readonly { verdict: AutopsyVerdict; principle: PsychPrinciple }[], goalType: RehearsalGoal, lang: ChatLang): string {
  const worst = turns.find((t) => t.verdict === 'bad') ?? turns.find((t) => t.verdict === 'mixed') ?? turns[0]
  return FALLBACK_LESSON[lang][worst?.principle ?? (goalType === 'difficult_talk' ? 'voss' : 'lewicki')]
}
