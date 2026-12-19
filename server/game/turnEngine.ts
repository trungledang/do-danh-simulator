import type { ChatLang, ChatMessage, RehearsalChannel, Scenario, XRayHighlight } from '../../shared/contract'
import { EMAIL_LIMITS, GAME } from '../../shared/contract'
import { classifySubject, replySubjectFor } from '../../shared/email'
import { clampReply } from '../../shared/game'
import { buildXRay } from '../../shared/xray'
import type { ReplyBubble, ReplyPace } from '../../shared/bubbles'
import { bubblesToText, clampReplies, withDelays } from '../../shared/bubbles'
import { detectRobotic, isNearRepeat } from '../../shared/robotic'
import { detectSarcasmOrContempt } from '../../shared/sarcasm'
import type { GoalType, ReasonDifficulty, RubricSignals, TurnMode, TurnOutcome } from '../../shared/rules'
import { NO_APOLOGY_SIGNALS, NO_DIFFICULT_TALK_SIGNALS, resolveTurn } from '../../shared/rules'
import type { SafetyNotice } from '../../shared/safety'
import { buildSafetyNotice, detectCrisis } from '../../shared/safety'
import type { Llm } from '../llm'
import { toLlmHistory } from '../prompt'
import type { PersonaProfile } from '../personas'
import { buildTurnSystemPrompt, turnJsonSchema } from '../turnPrompt'
import { applyEvidence, parseV3Turn } from './turnParse'

// Động cơ một lượt v3 (F45). Thứ tự:
// 1. Code soi khủng hoảng trong tin nhắn → dừng ngay, KHÔNG gọi AI.
// 2. AI chấm (+ nhập vai nếu gói thường). AI cũng có thể báo khủng hoảng cho câu mơ hồ.
// 3. Code kiểm bằng chứng trích dẫn, đo văn mẫu, đo lặp ý.
// 4. Code tính điểm, cảm xúc, trạng thái, khoá điều thầm mong (shared/rules.ts resolveTurn).
// 5. Gói Pro: gọi AI lần 2 để nhập vai đúng cảm xúc code vừa tính.
// 6. Kẹp bong bóng theo cảm xúc, gắn nhịp gõ.

/** Gói thường: một model làm cả hai việc. Gói Pro: tách chấm và nhập vai (server/ai/providerRouter.ts). */
export interface TurnLlms {
  pipeline: 'single' | 'dual'
  combined: Llm
  judge?: Llm
  actor?: Llm
}

export interface EngineState {
  scenario: Scenario
  score: number
  turnsUsed: number
  history: ChatMessage[]
  difficulty?: ReasonDifficulty
  goalType?: GoalType
  mode?: TurnMode
  patience?: number | null
  secretWishClaimed?: boolean
  rollingSummary?: string
  /** W2: tính cách dựng từ hồ sơ người quen */
  profile?: PersonaProfile
  /** W3: kênh tập, mặc định chat */
  channel?: RehearsalChannel
}

export type EngineResult =
  | { kind: 'safety'; notice: SafetyNotice; outcome: TurnOutcome }
  | {
      kind: 'turn'
      outcome: TurnOutcome
      bubbles: ReplyBubble[]
      reply: string
      downgraded: string[]
      /** W3, kênh email: soi từng câu trong thân thư người chơi */
      xray?: XRayHighlight[]
      /** W3, kênh email: tiêu đề thư trả lời */
      replySubject?: string
    }

export interface EngineOptions {
  pace?: ReplyPace
  rand?: () => number
  /** W3, kênh email: tiêu đề thư người chơi vừa gửi (message là thân thư) */
  subject?: string
  /** trần mỗi lần gọi AI, mặc định TURN_LLM_TIMEOUT_MS */
  timeoutMs?: number
}

/** Lá thư AI nhìn thấy và nơi kiểm câu trích bằng chứng: tiêu đề + dòng trống + thân thư. */
export function composeEmailForLlm(subject: string | undefined, body: string, lang: ChatLang): string {
  const s = subject?.trim() ?? ''
  const label = lang === 'en' ? 'Subject' : 'Tiêu đề'
  const empty = lang === 'en' ? '(no subject)' : '(không có tiêu đề)'
  return `${label}: ${s || empty}\n\n${body}`
}

const SUBJECT_LINE = /^\s*(?:tiêu đề|subject|re)\s*:[^\n]*\n+/iu

/** Gộp mọi bong bóng thành một thân thư, bỏ dòng tiêu đề lỡ viết vào, kẹp ≤ EMAIL_LIMITS.replyBody ở ranh giới câu. */
export function toEmailBody(raw: unknown[]): string {
  const parts = raw
    .map((b) => (typeof b === 'string' ? b : typeof b === 'object' && b !== null && typeof (b as { text?: unknown }).text === 'string' ? (b as { text: string }).text : ''))
    .map((t) => t.trim())
    .filter((t) => t !== '')
  const joined = parts.join('\n\n').replace(SUBJECT_LINE, '').trim()
  return joined === '' ? '' : clampReply(joined, EMAIL_LIMITS.replyBody)
}

const asLlms = (llm: Llm | TurnLlms): TurnLlms => ('generateJson' in llm ? { pipeline: 'single', combined: llm } : llm)

/**
 * Trần thời gian cho MỘT lần gọi AI trong lượt (cả chuỗi dự phòng). Groq tự ngắt sau 20 giây mỗi model, nhưng Gemini
 * không có hạn giờ: AI treo thì lượt treo theo và khoá phiên (busy) không bao giờ mở. Hết giờ = AI lỗi → 502, trả lượt
 * (blueprint ca 14). 45 giây chừa đủ cho một model Groq hết giờ rồi model sau trả lời.
 */
export const TURN_LLM_TIMEOUT_MS = 45_000

async function callJson(llm: Llm, req: Parameters<Llm['generateJson']>[0], tag: string, timeoutMs: number): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`quá ${timeoutMs}ms`)), timeoutMs)
  })
  try {
    return await Promise.race([llm.generateJson(req), timeout])
  } catch {
    console.error(`[turn:${tag}] LLM lỗi`)
    return null
  } finally {
    clearTimeout(timer)
  }
}

// Lượt trước của chính người chơi: để code tự bắt "lặp ý", không chỉ tin AI.
const REPEAT_WINDOW = 3
const previousUserTexts = (history: ChatMessage[]) =>
  history
    .filter((m) => m.role === 'user')
    .slice(-REPEAT_WINDOW)
    .map((m) => m.text)

/** null khi AI lỗi hoặc trả dữ liệu hỏng: route trả 502, người chơi không mất lượt. */
export async function runTurn(
  llmOrLlms: Llm | TurnLlms,
  state: EngineState,
  message: string,
  opts: EngineOptions = {},
): Promise<EngineResult | null> {
  const { scenario, score, turnsUsed, history } = state
  const lang = scenario.chatLang ?? 'vi'
  const goalType = state.goalType ?? 'apology'
  const mode = state.mode ?? 'classic'
  const patience = state.patience ?? null
  const secretWishClaimed = state.secretWishClaimed ?? false
  const difficulty: ReasonDifficulty = state.difficulty ?? scenario.difficulty ?? 'medium'
  const channel: RehearsalChannel = state.channel ?? 'chat'
  const isEmail = channel === 'email'
  // Email: AI đọc cả tiêu đề lẫn thân thư, bằng chứng kiểm trên cùng chuỗi đó. Trí nhớ chỉ giữ thân thư.
  const llmMessage = isEmail ? composeEmailForLlm(opts.subject, message, lang) : message
  const timeoutMs = opts.timeoutMs ?? TURN_LLM_TIMEOUT_MS

  const emptyRubric: RubricSignals =
    goalType === 'apology'
      ? { goalType, signals: NO_APOLOGY_SIGNALS }
      : { goalType: 'difficult_talk', signals: NO_DIFFICULT_TALK_SIGNALS }
  const base = {
    rubric: emptyRubric,
    difficulty,
    score,
    turnsUsed,
    mode,
    patience,
    secretWishClaimed,
    channel,
  }
  const halt = (kind: 'self_harm' | 'abuse'): EngineResult => ({
    kind: 'safety',
    notice: buildSafetyNotice(kind, lang),
    outcome: resolveTurn({ ...base, safetyCrisis: true }),
  })

  // 1. Lớp code: câu rõ nghĩa thì dừng ngay, không gửi nội dung này cho AI.
  const crisis = detectCrisis(llmMessage)
  if (crisis) return halt(crisis)

  const llms = asLlms(llmOrLlms)
  const isDual = llms.pipeline === 'dual' && llms.judge !== undefined && llms.actor !== undefined
  const turnsLeft = GAME.MAX_TURNS - turnsUsed
  const llmHistory = toLlmHistory(history, lang)
  const promptOpts = {
    goalType,
    patience: mode === 'ranked' ? patience : null,
    isUnlimited: mode === 'unlimited',
    rollingSummary: state.rollingSummary,
    profile: state.profile,
    channel,
  }

  const accepts = (part: 'judge' | 'combined' | 'actor') => (raw: string) => {
    const parsed = parseV3Turn(raw, goalType, part)
    if (!parsed) return false
    return !!parsed.safety || part === 'judge' || !isEmail || toEmailBody(parsed.bubbles) !== ''
  }

  // 2. Chấm (+ nhập vai).
  const judgePart = isDual ? 'judge' : 'combined'
  const raw = await callJson(
    isDual ? llms.judge! : llms.combined,
    {
      system: buildTurnSystemPrompt(scenario, score, turnsLeft, { ...promptOpts, part: judgePart }),
      history: llmHistory,
      message: llmMessage,
      jsonSchema: turnJsonSchema(goalType, judgePart, channel),
      accepts: accepts(judgePart),
    },
    judgePart,
    timeoutMs,
  )
  if (raw === null) return null
  const parsed = parseV3Turn(raw, goalType, judgePart)
  if (!parsed) {
    return null
  }
  if (parsed.safety) return halt(parsed.safety)

  // 3. Bằng chứng tất định từ code.
  const { rubric, downgraded } = applyEvidence(parsed, llmMessage)
  const codeChecks = {
    isRobotic: detectRobotic(message, { channel, lang }).isRobotic,
    isRepeat: isNearRepeat(message, previousUserTexts(history)),
    // R1 (F72): mỉa mai, khinh miệt, xin lỗi giả do code bắt, để model miễn phí bỏ sót vẫn không được cộng điểm
    sarcasm: detectSarcasmOrContempt(message, lang).kind,
    ...(isEmail ? { subject: classifySubject(opts.subject, lang) } : {}),
  }

  // 4. Code tính điểm.
  const outcome = resolveTurn({ ...base, rubric, safetyCrisis: false, codeChecks })

  // 5. Gói Pro: nhập vai với cảm xúc đã tính.
  let rawBubbles = parsed.bubbles
  if (isDual) {
    const actorRaw = await callJson(
      llms.actor!,
      {
        system: buildTurnSystemPrompt(scenario, outcome.score, turnsLeft - 1, {
          ...promptOpts,
          part: 'actor',
          actorBrief: { emotion: outcome.emotion, delta: outcome.delta, reasonCodes: outcome.reasonCodes },
        }),
        history: llmHistory,
        message: llmMessage,
        jsonSchema: turnJsonSchema(goalType, 'actor', channel),
        accepts: accepts('actor'),
      },
      'actor',
      timeoutMs,
    )
    const acted = actorRaw === null ? null : parseV3Turn(actorRaw, goalType, 'actor')
    if (!acted) return null
    if (acted.safety) return halt(acted.safety)
    rawBubbles = acted.bubbles
  }

  const pace = { pace: opts.pace ?? 'natural', reducedMotion: false, rand: opts.rand ?? Math.random } as const
  if (isEmail) {
    // 6'. Email: một thư trả lời, một bong bóng; X-Ray soi thân thư người chơi (luật code + câu trích AI đã kiểm).
    const body = toEmailBody(rawBubbles)
    if (body === '') {
      return null
    }
    return {
      kind: 'turn',
      outcome,
      bubbles: withDelays([{ text: body }], pace),
      reply: body,
      downgraded,
      xray: buildXRay(message, parsed.highlights, { lang, channel }),
      replySubject: replySubjectFor(opts.subject, lang),
    }
  }

  // 6. Kẹp số bong bóng theo cảm xúc CODE tính (không theo cảm xúc AI tự diễn).
  const clean = clampReplies(rawBubbles, outcome.emotion)
  if (clean.length === 0) {
    return null
  }
  const bubbles = withDelays(clean, pace)
  return { kind: 'turn', outcome, bubbles, reply: bubblesToText(clean), downgraded }
}
