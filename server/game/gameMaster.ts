import type { ChatMessage, Difficulty, HintResponse, Scenario, TurnResponse } from '../../shared/contract'
import { GAME } from '../../shared/contract'
import {
  applyTurn,
  buildReasonCodes,
  computeDelta,
  emotionFromScore,
  getStatus,
  isInstantBlock,
  parseHint,
  parseJudgeTurn,
  reasonCodesToLegacyText,
} from '../../shared/game'
import type { Llm } from '../llm'
import { getPersona } from '../personas'
import {
  buildHintSystemPrompt,
  buildTurnSystemPrompt,
  formatTranscript,
  HINT_JSON_SCHEMA,
  toLlmHistory,
  TURN_JSON_SCHEMA,
} from '../prompt'

// Một lượt chơi và một lần hỏi Quân sư, dùng chung cho khách và người đã đăng nhập.
// Cả hai trả null khi AI lỗi hoặc trả dữ liệu hỏng: route trả 502, người chơi không mất lượt.

export interface GameState {
  scenario: Scenario
  score: number
  turnsUsed: number
  history: ChatMessage[]
  difficulty?: Difficulty
}

export interface PlayedTurn {
  response: TurnResponse
  hasGuessedWish: boolean
}

export async function playTurn(llm: Llm, state: GameState, message: string): Promise<PlayedTurn | null> {
  const { scenario, score, turnsUsed, history, difficulty } = state
  let raw: string
  try {
    raw = await llm.generateJson({
      system: buildTurnSystemPrompt(scenario, score, GAME.MAX_TURNS - turnsUsed),
      history: toLlmHistory(history),
      message,
      jsonSchema: TURN_JSON_SCHEMA,
    })
  } catch (err) {
    console.error('[turn] LLM lỗi:', (err as Error).message)
    return null
  }

  const judged = parseJudgeTurn(raw)
  if (!judged) {
    console.error('[turn] output hỏng:', raw.slice(0, 200))
    return null
  }

  // LLM nhận diện tín hiệu, code tính điểm (shared/game.ts).
  const blocked = isInstantBlock(judged.signals)
  const delta = blocked ? -score : computeDelta(judged.signals, score, difficulty ?? scenario.difficulty)
  const newScore = blocked ? 0 : applyTurn(score, delta) // block vượt giới hạn ±30/lượt
  const reasonCodes = buildReasonCodes(judged.signals, { isBlocked: blocked })
  const response: TurnResponse = {
    reply: judged.reply,
    delta,
    emotion: emotionFromScore(newScore),
    score: newScore,
    status: getStatus(newScore, turnsUsed + 1),
    reasons: reasonCodesToLegacyText(reasonCodes),
    reasonCodes: [...reasonCodes],
  }
  // Hết ván mới tiết lộ bí mật (để màn kết quả có "à hoá ra là thế", người chơi muốn chơi lại).
  if (response.status !== 'playing') response.secretWish = getPersona(scenario.id)?.secretWish
  return { response, hasGuessedWish: judged.signals.secretWish }
}

// Quân sư AI: chatbot hỗ trợ người chơi. Hội thoại gửi dạng transcript trong 1 tin
// (Quân sư là người ngoài cuộc, không phải 1 bên của cuộc chat).
export async function askAdvisor(llm: Llm, state: Pick<GameState, 'scenario' | 'score' | 'history'>): Promise<HintResponse | null> {
  const { scenario, score, history } = state
  let raw: string
  try {
    raw = await llm.generateJson({
      system: buildHintSystemPrompt(scenario, score),
      history: [],
      message: `Hội thoại đến giờ:\n${formatTranscript(history, scenario.partnerName)}\n\nGợi ý câu tiếp theo cho người chơi.`,
      jsonSchema: HINT_JSON_SCHEMA,
    })
  } catch (err) {
    console.error('[hint] LLM lỗi:', (err as Error).message)
    return null
  }
  const hint = parseHint(raw)
  if (!hint) console.error('[hint] output hỏng:', raw.slice(0, 200))
  return hint
}
