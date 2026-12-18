import type { ChatMessage, Scenario } from '../../shared/contract'
import { GAME } from '../../shared/contract'
import type { ReplyBubble, ReplyPace } from '../../shared/bubbles'
import { bubblesToText, clampReplies, withDelays } from '../../shared/bubbles'
import { detectRobotic, isNearRepeat } from '../../shared/robotic'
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
}

export type EngineResult =
  | { kind: 'safety'; notice: SafetyNotice; outcome: TurnOutcome }
  | { kind: 'turn'; outcome: TurnOutcome; bubbles: ReplyBubble[]; reply: string; downgraded: string[] }

export interface EngineOptions {
  pace?: ReplyPace
  rand?: () => number
}

const asLlms = (llm: Llm | TurnLlms): TurnLlms => ('generateJson' in llm ? { pipeline: 'single', combined: llm } : llm)

async function callJson(llm: Llm, req: Parameters<Llm['generateJson']>[0], tag: string): Promise<string | null> {
  try {
    return await llm.generateJson(req)
  } catch (err) {
    console.error(`[turn:${tag}] LLM lỗi:`, (err as Error).message)
    return null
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
  }
  const halt = (kind: 'self_harm' | 'abuse'): EngineResult => ({
    kind: 'safety',
    notice: buildSafetyNotice(kind, lang),
    outcome: resolveTurn({ ...base, safetyCrisis: true }),
  })

  // 1. Lớp code: câu rõ nghĩa thì dừng ngay, không gửi nội dung này cho AI.
  const crisis = detectCrisis(message)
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
  }

  // 2. Chấm (+ nhập vai).
  const judgePart = isDual ? 'judge' : 'combined'
  const raw = await callJson(
    isDual ? llms.judge! : llms.combined,
    {
      system: buildTurnSystemPrompt(scenario, score, turnsLeft, { ...promptOpts, part: judgePart }),
      history: llmHistory,
      message,
      jsonSchema: turnJsonSchema(goalType, judgePart),
    },
    judgePart,
  )
  if (raw === null) return null
  const parsed = parseV3Turn(raw, goalType, judgePart)
  if (!parsed) {
    console.error('[turn] output hỏng:', raw.slice(0, 200))
    return null
  }
  if (parsed.safety) return halt(parsed.safety)

  // 3. Bằng chứng tất định từ code.
  const { rubric, downgraded } = applyEvidence(parsed, message)
  const codeChecks = {
    isRobotic: detectRobotic(message, { channel: 'chat', lang }).isRobotic,
    isRepeat: isNearRepeat(message, previousUserTexts(history)),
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
        message,
        jsonSchema: turnJsonSchema(goalType, 'actor'),
      },
      'actor',
    )
    const acted = actorRaw === null ? null : parseV3Turn(actorRaw, goalType, 'actor')
    if (!acted) return null
    rawBubbles = acted.bubbles
  }

  // 6. Kẹp số bong bóng theo cảm xúc CODE tính (không theo cảm xúc AI tự diễn).
  const clean = clampReplies(rawBubbles, outcome.emotion)
  if (clean.length === 0) {
    console.error('[turn] không có bong bóng dùng được:', JSON.stringify(rawBubbles).slice(0, 200))
    return null
  }
  const bubbles = withDelays(clean, { pace: opts.pace ?? 'natural', reducedMotion: false, rand: opts.rand ?? Math.random })
  return { kind: 'turn', outcome, bubbles, reply: bubblesToText(clean), downgraded }
}
