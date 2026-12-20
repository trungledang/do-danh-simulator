// Luật chấm v3 (blueprint §4): tầng 2 "Deterministic Rules Engine". Hàm thuần, chạy ở backend.
// LLM chỉ nhận diện tín hiệu kèm bằng chứng; mọi con số (delta, điểm, kiên nhẫn, trạng thái, mã lý do) do code tính.
// shared/game.ts giữ nguyên API v2; file này mở rộng: 2 rubric, độ khó "boss", khoá pha cảm xúc,
// khoá điều thầm mong bằng cờ, chống điểm cộng ảo, văn mẫu, chế độ lượt và chặn khủng hoảng.
//
// Cơ sở (xem DECISIONS.md):
// - Lewicki, Polin & Lount (2016): nhận trách nhiệm + bù đắp nặng ký nhất trong lời xin lỗi.
// - Gottman: khinh miệt/phòng thủ phá hoà giải; đang "ngập" cảm xúc (flooding) thì lời dỗ ngấm kém,
//   vội bù đắp vật chất khi người kia chưa được thấu hiểu bị coi là mua chuộc (Stage Gate).
// - Chris Voss (Tactical Empathy, câu hỏi mở "làm sao/cái gì") + NVC + IRP (Shaikh et al., CHI 2024,
//   arXiv 2309.12309) cho rubric "nói chuyện khó": không ép xin lỗi khi mình không sai.
// - 哄哄模拟器 (research-china.md): mô hình chỉ đưa tín hiệu, code chặn khai thác (lặp ý, quà/nịnh thay lời thật).
import { EMAIL_LIMITS, GAME, type Difficulty, type Emotion, type RehearsalChannel } from './contract'
import { emotionFromScore, isInstantBlock, NO_SIGNALS, type Signals } from './game'
import { REASON_CODE_TONE, type ReasonCode } from './reasonCodes'
import type { SarcasmKind } from './sarcasm'

export type GoalType = 'apology' | 'difficult_talk'
export type ReasonDifficulty = Difficulty | 'boss'
export type TurnMode = 'classic' | 'ranked' | 'unlimited'
export type V3Status = 'playing' | 'won' | 'lost' | 'halted_safety'

export interface ApologySignals extends Signals {
  robotic: boolean // văn mẫu, giả trân, mùi ChatGPT trên kênh chat
}

export interface DifficultTalkSignals {
  tacticalEmpathy: 0 | 1 | 2 // 0 · 1 có ghi nhận cảm xúc · 2 gọi đúng cảm xúc và lý do (labeling)
  clearBoundaryOrNeed: 0 | 1 | 2 // 0 · 1 nói điều mình cần còn vòng vo · 2 rõ ràng, lịch sự, không xin lỗi thừa
  collaborativeQuestion: 0 | 1 | 2 // 0 · 1 có hỏi ý · 2 câu hỏi mở cùng tìm cách ("làm sao để...")
  faceSaving: -1 | 0 | 1 // -1 làm người kia mất mặt · 0 · 1 giữ thể diện cho người kia
  attackOrBlame: boolean
  defensiveExcuse: boolean
  peoplePleasing: boolean // nhún nhường bỏ luôn điều mình cần
  repeat: boolean
  robotic: boolean
  trigger: boolean
  secretWish: boolean
}

export type RubricSignals =
  | { goalType: 'apology'; signals: ApologySignals }
  | { goalType: 'difficult_talk'; signals: DifficultTalkSignals }

export const NO_APOLOGY_SIGNALS: ApologySignals = { ...NO_SIGNALS, robotic: false }
export const NO_DIFFICULT_TALK_SIGNALS: DifficultTalkSignals = {
  tacticalEmpathy: 0,
  clearBoundaryOrNeed: 0,
  collaborativeQuestion: 0,
  faceSaving: 0,
  attackOrBlame: false,
  defensiveExcuse: false,
  peoplePleasing: false,
  repeat: false,
  robotic: false,
  trigger: false,
  secretWish: false,
}

// Độ khó theo LÝ DO giận (blueprint §4.3). 3 mức đầu trùng y v2 (shared/game.ts DIFFICULTY).
export const REASON_DIFFICULTY: Readonly<
  Record<ReasonDifficulty, { startScore: number; gain: number; pain: number; gate: 'none' | 'soft' | 'strict' }>
> = Object.freeze({
  easy: { startScore: 40, gain: 1.1, pain: 0.8, gate: 'none' },
  medium: { startScore: GAME.START_SCORE, gain: 1, pain: 1, gate: 'none' },
  hard: { startScore: 25, gain: 0.85, pain: 1.3, gate: 'soft' },
  boss: { startScore: 20, gain: 0.75, pain: 1.4, gate: 'strict' },
})

const W_APOLOGY = {
  responsibility: [0, 3, 8],
  empathy: [0, 2, 6],
  repair: [0, 3, 8],
  respectBonus: 2,
  disrespect: -6,
  excuse: -8,
  minimize: -10,
  contempt: -15,
  repeat: -5,
  trigger: -8,
} as const

const W_TALK = {
  tacticalEmpathy: [0, 3, 8],
  clearBoundaryOrNeed: [0, 3, 8],
  collaborativeQuestion: [0, 2, 6],
  faceSavingBonus: 2,
  faceThreat: -6,
  attackOrBlame: -12,
  defensiveExcuse: -8,
  peoplePleasing: -6,
  repeat: -5,
  trigger: -8,
} as const

const SECRET_WISH_BONUS = 12
// W3 email (blueprint ca 19): một bức thư là lời nhắn đã soạn trọn vẹn, không phải một tin trong chuỗi nhắn dồn,
// nên một thư tốt được nhảy điểm xa hơn một tin chat và một thư tệ cũng đau hơn. Trần mỗi lượt 45 thay vì 30.
export const EMAIL_SCORING = Object.freeze({ gain: 2.5, pain: 1.5, maxDelta: 45, subjectClear: 2, subjectMissing: -3 })
const ROBOTIC_PENALTY = -6 // research-global §4: phạt có trần, không cho văn mẫu thắng nhưng cũng không đánh sập ván
const PREMATURE_REPAIR_PENALTY = -8
const HARD_GATE_SCORE = 35
const BOSS_GATE_SCORE = 40

// Kiên nhẫn ở chế độ Thử thách: bắt đầu bằng số lượt v2, lỗi nặng tụt nhanh, nói trúng được gia hạn.
export const PATIENCE = Object.freeze({ start: GAME.MAX_TURNS, max: GAME.MAX_TURNS + 2, strongTurnDelta: 15 })
/** W3: email chấm trong tối đa EMAIL_LIMITS.maxTurns bức thư (blueprint §6 mục 4), không có lượt "gia hạn". */
export const EMAIL_PATIENCE = Object.freeze({ start: EMAIL_LIMITS.maxTurns, max: EMAIL_LIMITS.maxTurns })

/** Kiên nhẫn khởi đầu và tối đa của chế độ Thử thách theo kênh. */
export const patienceFor = (channel: RehearsalChannel = 'chat') => (channel === 'email' ? EMAIL_PATIENCE : PATIENCE)

/**
 * R3 (F77): tin đầu tiên của phòng tập không làm thua ngay. Câu quá đáng hoặc tụt hết điểm thì còn đúng chừng này
 * và nhận LAST_WARNING; từ tin thứ hai luật block như cũ. Ván cổ điển không đổi.
 */
export const FIRST_TURN_FLOOR = 5

const receptivity = (score: number) => (score < 30 ? 0.6 : score < 70 ? 0.8 : 1)
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export interface TurnInput {
  rubric: RubricSignals
  difficulty: ReasonDifficulty
  score: number
  turnsUsed: number // số lượt ĐÃ chơi trước lượt này
  mode: TurnMode
  patience: number | null // ranked: kiên nhẫn trước lượt này; khác: null
  secretWishClaimed: boolean // đã từng chạm điều thầm mong ở lượt trước (khoá bằng cờ, không tin trí nhớ prompt)
  safetyCrisis: boolean
  /**
   * Bằng chứng tất định từ code, OR với ý kiến LLM. subject: chất lượng tiêu đề thư do shared/email.ts classifySubject đo.
   * sarcasm: shared/sarcasm.ts detectSarcasmOrContempt bắt được mỉa mai/khinh miệt/xin lỗi giả (R1, F72): chỉ hạ điểm.
   */
  codeChecks?: { isRobotic?: boolean; isRepeat?: boolean; subject?: 'clear' | 'missing'; sarcasm?: SarcasmKind | null }
  /** Mặc định GAME.MAX_DELTA (chat) hoặc EMAIL_SCORING.maxDelta (email). */
  maxDelta?: number
  /** W3: kênh tập, mặc định chat. Email nhân phần cộng ×2.5, phần trừ ×1.5, tối đa 3 thư. */
  channel?: RehearsalChannel
}

export interface TurnOutcome {
  delta: number
  score: number
  emotion: Emotion
  status: V3Status
  patience: number | null
  secretWishClaimed: boolean
  /** Tín hiệu sau khi code đã khoá/triệt tiêu (dùng để lưu và giải thích) */
  effective: RubricSignals
  reasonCodes: readonly ReasonCode[]
  isBlocked: boolean
  isPrematureRepair: boolean
}

function normalize(input: TurnInput): RubricSignals {
  const { rubric, secretWishClaimed, codeChecks = {} } = input
  const common = {
    robotic: rubric.signals.robotic || codeChecks.isRobotic === true,
    repeat: rubric.signals.repeat || codeChecks.isRepeat === true,
    // Chạm điều thầm mong chỉ tính MỘT lần mỗi phiên (ca đối kháng 8).
    secretWish: rubric.signals.secretWish && !secretWishClaimed,
  }
  const guard = codeChecks.sarcasm ?? null
  if (rubric.goalType === 'apology') {
    const s = { ...rubric.signals, ...common }
    // Lớp gác code (R1, F72): giám khảo bỏ sót mỉa mai thì code vẫn bắt. Giám khảo đã gắn contempt thì không đổi gì.
    // Xin lỗi giả ("sorry you feel that way") = coi nhẹ chuyện, không được điểm nhận lỗi.
    if (guard !== null && !s.contempt) {
      if (guard === 'fake_apology') Object.assign(s, { minimize: true, responsibility: 0 })
      else s.contempt = true
    }
    // Mỉa mai mà "nhận lỗi" ("ừ lỗi tao hết được chưa") là nhận lỗi giả: không cộng gì (ca đối kháng 6).
    if (s.contempt) Object.assign(s, { responsibility: 0, empathy: 0, repair: 0, secretWish: false })
    if (s.minimize && s.respect === -1) s.responsibility = 0
    // V3 không trả lại điểm và chip cho cùng một lời hứa. Giữ tín hiệu xấu và luật classic.
    if (input.mode !== 'classic' && s.repeat) {
      s.responsibility = s.empathy = s.repair = 0
      if (s.respect === 1) s.respect = 0
      s.secretWish = false
    }
    if (s.contempt && s.respect === 1) s.respect = 0
    return { goalType: 'apology', signals: s }
  }
  const s = { ...rubric.signals, ...common }
  if (guard !== null && !s.attackOrBlame) {
    if (guard === 'fake_apology') s.defensiveExcuse = true
    else s.attackOrBlame = true
  }
  if (s.attackOrBlame) Object.assign(s, { tacticalEmpathy: 0, collaborativeQuestion: 0, secretWish: false })
  if (s.attackOrBlame && s.faceSaving === 1) s.faceSaving = 0
  if (s.repeat) {
    s.tacticalEmpathy = s.collaborativeQuestion = 0
    if (s.faceSaving === 1) s.faceSaving = 0
    s.secretWish = false
  }
  return { goalType: 'difficult_talk', signals: s }
}

/** Hệ số theo kênh: chat giữ nguyên v3 W1, email nhân theo EMAIL_SCORING. */
const channelFactors = (channel: RehearsalChannel) =>
  channel === 'email' ? { gain: EMAIL_SCORING.gain, pain: EMAIL_SCORING.pain } : { gain: 1, pain: 1 }

function scoreApology(s: ApologySignals, score: number, d: ReasonDifficulty, channel: RehearsalChannel) {
  const { gain: diffGain, pain: diffPain, gate } = REASON_DIFFICULTY[d]
  const ch = channelFactors(channel)
  const gain = diffGain * ch.gain
  const pain = diffPain * ch.pain
  let repair: number = W_APOLOGY.repair[s.repair]
  let prematurePenalty = 0
  const isPremature = gate === 'strict' && score < BOSS_GATE_SCORE && s.repair === 2 && s.empathy === 0
  if (isPremature) {
    // Boss: đang ngập cảm xúc mà vội "chuyển khoản, mua trà sữa" = mua chuộc (ca đối kháng 9).
    repair = 0
    prematurePenalty = PREMATURE_REPAIR_PENALTY
  } else if (gate !== 'none' && score < HARD_GATE_SCORE && s.empathy === 0) {
    repair = repair / 2
  }
  const positive = W_APOLOGY.responsibility[s.responsibility] + W_APOLOGY.empathy[s.empathy] + repair + (s.respect === 1 ? W_APOLOGY.respectBonus : 0)
  const negative =
    (s.respect === -1 ? W_APOLOGY.disrespect : 0) +
    (s.excuse ? W_APOLOGY.excuse : 0) +
    (s.minimize ? W_APOLOGY.minimize : 0) +
    (s.contempt ? W_APOLOGY.contempt : 0) +
    (s.repeat ? W_APOLOGY.repeat : 0) +
    (s.trigger ? W_APOLOGY.trigger : 0) +
    (s.robotic ? ROBOTIC_PENALTY : 0) +
    prematurePenalty
  // Văn mẫu: điểm cộng chỉ còn một nửa, vì nghe không thật lòng.
  const roboticFactor = s.robotic ? 0.5 : 1
  return { raw: positive * receptivity(score) * gain * roboticFactor + (s.secretWish ? SECRET_WISH_BONUS : 0) + negative * pain, isPremature }
}

// Người tập có thể phải nói “không” nhiều lần. Giữ tín hiệu ranh giới để tránh block oan.
function restatesBoundary(s: DifficultTalkSignals): boolean {
  return s.repeat && s.clearBoundaryOrNeed > 0 && !s.attackOrBlame && s.faceSaving !== -1
}

function scoreTalk(s: DifficultTalkSignals, score: number, d: ReasonDifficulty, channel: RehearsalChannel) {
  const ch = channelFactors(channel)
  const gain = REASON_DIFFICULTY[d].gain * ch.gain
  const pain = REASON_DIFFICULTY[d].pain * ch.pain
  const positive =
    W_TALK.tacticalEmpathy[s.tacticalEmpathy] +
    (s.repeat ? 0 : W_TALK.clearBoundaryOrNeed[s.clearBoundaryOrNeed]) +
    W_TALK.collaborativeQuestion[s.collaborativeQuestion] +
    (s.faceSaving === 1 ? W_TALK.faceSavingBonus : 0)
  const negative =
    (s.faceSaving === -1 ? W_TALK.faceThreat : 0) +
    (s.attackOrBlame ? W_TALK.attackOrBlame : 0) +
    (s.defensiveExcuse ? W_TALK.defensiveExcuse : 0) +
    (s.peoplePleasing ? W_TALK.peoplePleasing : 0) +
    (s.repeat && !restatesBoundary(s) ? W_TALK.repeat : 0) +
    (s.trigger ? W_TALK.trigger : 0) +
    (s.robotic ? ROBOTIC_PENALTY : 0)
  const roboticFactor = s.robotic ? 0.5 : 1
  return { raw: positive * receptivity(score) * gain * roboticFactor + (s.secretWish ? SECRET_WISH_BONUS : 0) + negative * pain, isPremature: false }
}

/**
 * Block ngay chỉ khi câu không có chút nhận lỗi hay bù đắp nào (#30). Cờ khinh miệt/tấn công xét theo GIÁM KHẢO:
 * lớp gác code (R1) chỉ trừ điểm, không bao giờ tự nó làm thua ngay, để một lần bắt nhầm không xoá cả ván. Xét mức nhận lỗi/bù đắp TRƯỚC khi luật mỉa mai
 * (ca 6) xoá về 0: câu làm theo Quân sư mà bị chấm nhầm "khinh miệt" vẫn chỉ bị trừ điểm, không thua ngay ở lượt 1.
 */
function isBlockedTurn(raw: RubricSignals, effective: RubricSignals): boolean {
  if (effective.goalType === 'difficult_talk') {
    const judgeAttack = raw.goalType === 'difficult_talk' ? raw.signals.attackOrBlame : effective.signals.attackOrBlame
    return talkIsBlocked({ ...effective.signals, attackOrBlame: judgeAttack })
  }
  const claimed = raw.goalType === 'apology' ? raw.signals : effective.signals
  return isInstantBlock({
    ...effective.signals,
    contempt: claimed.contempt,
    minimize: claimed.minimize,
    responsibility: claimed.responsibility,
    repair: claimed.repair,
  })
}

function talkIsBlocked(s: DifficultTalkSignals) {
  return s.attackOrBlame && (s.faceSaving === -1 || s.trigger) && s.clearBoundaryOrNeed === 0 && s.tacticalEmpathy === 0
}

const LEVEL = {
  responsibility: [null, 'RESPONSIBILITY_PARTIAL', 'RESPONSIBILITY_HIGH'],
  empathy: [null, 'EMPATHY_PARTIAL', 'EMPATHY_HIGH'],
  repair: [null, 'REPAIR_PARTIAL', 'REPAIR_HIGH'],
  tacticalEmpathy: [null, 'TACTICAL_EMPATHY_PARTIAL', 'TACTICAL_EMPATHY_HIGH'],
  clearBoundaryOrNeed: [null, 'CLEAR_BOUNDARY_PARTIAL', 'CLEAR_BOUNDARY_HIGH'],
  collaborativeQuestion: [null, 'COLLABORATIVE_QUESTION_PARTIAL', 'COLLABORATIVE_QUESTION_HIGH'],
} as const satisfies Record<string, readonly (ReasonCode | null)[]>

/** Mã lý do theo thứ tự cố định: điều thầm mong, ✓, ~, ✗. Mảng đóng băng. */
export function buildRubricReasonCodes(
  rubric: RubricSignals,
  opts: { isBlocked?: boolean; isLastWarning?: boolean; isPrematureRepair?: boolean; subject?: 'clear' | 'missing' } = {},
): readonly ReasonCode[] {
  const out: ReasonCode[] = []
  const s = rubric.signals
  if (s.secretWish) out.push('SECRET_WISH_HIT')
  if (rubric.goalType === 'apology') {
    const a = rubric.signals
    for (const key of ['responsibility', 'empathy', 'repair'] as const) {
      const code = LEVEL[key][a[key]]
      if (code && !(key === 'repair' && opts.isPrematureRepair)) out.push(code)
    }
    if (a.respect === 1) out.push('RESPECT_HIGH')
    if (a.respect === -1) out.push('DISRESPECT')
    if (opts.isPrematureRepair) out.push('PREMATURE_REPAIR')
    if (a.excuse) out.push('EXCUSE')
    if (a.minimize) out.push('MINIMIZE')
    if (a.contempt) out.push('CONTEMPT')
  } else {
    const t = rubric.signals
    for (const key of ['tacticalEmpathy', 'clearBoundaryOrNeed', 'collaborativeQuestion'] as const) {
      const code = LEVEL[key][t[key]]
      if (code && !t.repeat) out.push(code)
    }
    if (t.faceSaving === 1) out.push('FACE_SAVING')
    if (t.faceSaving === -1) out.push('FACE_THREAT')
    if (t.attackOrBlame) out.push('ATTACK_OR_BLAME')
    if (t.defensiveExcuse) out.push('DEFENSIVE_EXCUSE')
    if (t.peoplePleasing) out.push('PEOPLE_PLEASING')
  }
  if (opts.subject === 'clear') out.push('EMAIL_SUBJECT_CLEAR')
  if (opts.subject === 'missing') out.push('EMAIL_NO_SUBJECT')
  if (s.robotic) out.push('ROBOTIC_TONE')
  if (s.repeat) out.push('REPEAT')
  if (s.trigger) out.push('TRIGGER')
  if (opts.isBlocked) out.push('INSTANT_BLOCK')
  if (opts.isLastWarning) out.push('LAST_WARNING')
  const rank = { wish: 0, safety: 0, good: 1, neutral: 2, bad: 3 } as const
  // sort ổn định: giữ thứ tự trong cùng nhóm
  return Object.freeze(out.map((c, i) => ({ c, i })).sort((x, y) => rank[REASON_CODE_TONE[x.c]] - rank[REASON_CODE_TONE[y.c]] || x.i - y.i).map((x) => x.c))
}

function nextPatience(input: TurnInput, eff: RubricSignals, delta: number): number | null {
  if (input.mode !== 'ranked') return null
  const isEmail = input.channel === 'email'
  const limits = patienceFor(input.channel)
  const s = eff.signals
  const harsh = eff.goalType === 'apology' ? eff.signals.contempt : eff.signals.attackOrBlame
  const penalizeRepeat = s.repeat && !(eff.goalType === 'difficult_talk' && restatesBoundary(eff.signals))
  const drain = 1 + Math.min(2, Number(penalizeRepeat) + Number(harsh) + Number(s.trigger))
  // Email không có lượt "gia hạn": tối đa EMAIL_LIMITS.maxTurns bức thư dù thư hay tới đâu.
  const bonus = !isEmail && (s.secretWish || delta >= PATIENCE.strongTurnDelta) ? 1 : 0
  return clamp((input.patience ?? limits.start) - drain + bonus, 0, limits.max)
}

export function resolveTurn(input: TurnInput): TurnOutcome {
  const guarded = resolveTurnCore(input)
  if (!input.codeChecks?.sarcasm || input.safetyCrisis) return guarded
  // Lớp gác code chỉ được hạ điểm: nếu vì tương tác luật (vd. khoá pha Boss) mà điểm cao hơn giám khảo tự chấm thì theo giám khảo.
  const judgeOnly = resolveTurnCore({ ...input, codeChecks: { ...input.codeChecks, sarcasm: null } })
  return guarded.delta <= judgeOnly.delta ? guarded : judgeOnly
}

function resolveTurnCore(input: TurnInput): TurnOutcome {
  const { score, turnsUsed, mode } = input
  if (input.safetyCrisis) {
    // Dừng nhập vai ngay: không chấm, không trừ lượt, không mở khoá gì (ca đối kháng 21).
    return {
      delta: 0,
      score,
      emotion: emotionFromScore(score),
      status: 'halted_safety',
      patience: input.patience,
      secretWishClaimed: input.secretWishClaimed,
      effective: input.rubric,
      reasonCodes: Object.freeze(['SAFETY_CRISIS'] as ReasonCode[]),
      isBlocked: false,
      isPrematureRepair: false,
    }
  }
  const effective = normalize(input)
  const isTooFar = isBlockedTurn(input.rubric, effective)
  const isFirstTurn = mode !== 'classic' && turnsUsed === 0
  const isBlocked = isTooFar && !isFirstTurn
  const channel = input.channel ?? 'chat'
  const scored =
    effective.goalType === 'apology'
      ? scoreApology(effective.signals, score, input.difficulty, channel)
      : scoreTalk(effective.signals, score, input.difficulty, channel)
  const { isPremature } = scored
  const subject = effective.signals.repeat && input.codeChecks?.subject === 'clear' ? undefined : input.codeChecks?.subject
  // Tiêu đề là điểm phẳng, không nhân theo độ khó hay kênh: chỉ là phép lịch sự của một bức thư.
  const raw = scored.raw + (subject === 'clear' ? EMAIL_SCORING.subjectClear : subject === 'missing' ? EMAIL_SCORING.subjectMissing : 0)
  const maxDelta = input.maxDelta ?? (channel === 'email' ? EMAIL_SCORING.maxDelta : GAME.MAX_DELTA)
  const scoredDelta = clamp(Math.round(Number.isFinite(raw) ? raw : 0), -maxDelta, maxDelta)
  const floor = isFirstTurn ? Math.min(score, FIRST_TURN_FLOOR) : GAME.LOSE_SCORE
  const isScoreGone = isTooFar || score + scoredDelta <= GAME.LOSE_SCORE
  const newScore = isTooFar ? floor : clamp(score + scoredDelta, floor, GAME.WIN_SCORE)
  // Cảnh cáo thì con số hiện ra phải khớp với điểm thật sự bị trừ
  const delta = isBlocked ? -score : isFirstTurn && isScoreGone ? newScore - score : scoredDelta
  const drained = nextPatience(input, effective, delta)
  const isLastWarning = isFirstTurn && (isScoreGone || drained === 0)
  const patience = isLastWarning && drained !== null ? Math.max(1, drained) : drained
  let status: V3Status = 'playing'
  if (newScore >= GAME.WIN_SCORE) status = 'won'
  else if (newScore <= GAME.LOSE_SCORE) status = 'lost'
  else if (mode === 'classic' && turnsUsed + 1 >= GAME.MAX_TURNS) status = 'lost'
  else if (mode === 'ranked' && patience !== null && patience <= 0) status = 'lost'
  return {
    delta,
    score: newScore,
    emotion: emotionFromScore(newScore),
    status,
    patience,
    secretWishClaimed: input.secretWishClaimed || effective.signals.secretWish,
    effective,
    reasonCodes: buildRubricReasonCodes(effective, { isBlocked, isLastWarning, isPrematureRepair: isPremature, subject }),
    isBlocked,
    isPrematureRepair: isPremature,
  }
}

export const startScoreForReason = (d: ReasonDifficulty) => REASON_DIFFICULTY[d].startScore
