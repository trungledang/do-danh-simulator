import type { ChatMessage, Difficulty, HintResponse, Scenario, TurnResponse } from '../../shared/contract'
import { parseHint, reasonCodesToLegacyText } from '../../shared/game'
import type { Llm } from '../llm'
import { getPersona } from '../personas'
import { buildAdvisorMessage, buildHintSystemPrompt, HINT_JSON_SCHEMA } from '../prompt'
import type { EngineState, TurnLlms } from './turnEngine'
import { runTurn } from './turnEngine'

// Một lượt chơi và một lần hỏi Quân sư, dùng chung cho khách và người đã đăng nhập.
// Cả hai trả null khi AI lỗi hoặc trả dữ liệu hỏng: route trả 502, người chơi không mất lượt.

export interface GameState {
  scenario: Scenario
  score: number
  turnsUsed: number
  history: ChatMessage[]
  difficulty?: Difficulty
  /** Ván lưu đã từng chạm điều thầm mong: code khoá, không cộng lần hai. Khách không có thì coi như chưa. */
  hasGuessedWish?: boolean
}

export interface PlayedTurn {
  response: TurnResponse
  hasGuessedWish: boolean
  /** Dừng vì khủng hoảng: KHÔNG lưu lượt, không trừ lượt, không chấm. */
  isHalted: boolean
}

// Chế độ cổ điển của v2 chạy trên động cơ v3 (server/game/turnEngine.ts): cùng điểm, thêm bong bóng và chặn khủng hoảng.
export async function playTurn(llm: Llm | TurnLlms, state: GameState, message: string): Promise<PlayedTurn | null> {
  const { scenario, score, turnsUsed, history, difficulty } = state
  const result = await runTurn(
    llm,
    { scenario, score, turnsUsed, history, difficulty, mode: 'classic', secretWishClaimed: state.hasGuessedWish ?? false },
    message,
  )
  if (!result) return null
  const { outcome } = result

  if (result.kind === 'safety') {
    const response: TurnResponse = {
      reply: result.notice.message,
      delta: 0,
      emotion: outcome.emotion,
      score,
      status: 'playing',
      reasons: [],
      reasonCodes: [...outcome.reasonCodes],
      bubbles: [],
      safety: result.notice,
    }
    return { response, hasGuessedWish: state.hasGuessedWish ?? false, isHalted: true }
  }

  const status = outcome.status === 'halted_safety' ? 'playing' : outcome.status
  const response: TurnResponse = {
    reply: result.reply,
    delta: outcome.delta,
    emotion: outcome.emotion,
    score: outcome.score,
    status,
    reasons: reasonCodesToLegacyText(outcome.reasonCodes),
    reasonCodes: [...outcome.reasonCodes],
    bubbles: result.bubbles,
  }
  // Hết ván mới tiết lộ bí mật (để màn kết quả có "à hoá ra là thế", người chơi muốn chơi lại).
  if (status !== 'playing') response.secretWish = getPersona(scenario.id, scenario.chatLang)?.secretWish
  return { response, hasGuessedWish: outcome.secretWishClaimed, isHalted: false }
}

// Quân sư AI: chatbot hỗ trợ người chơi. Hội thoại gửi dạng transcript trong 1 tin
// (Quân sư là người ngoài cuộc, không phải 1 bên của cuộc chat).
export async function askAdvisor(llm: Llm, state: Pick<EngineState, 'scenario' | 'score' | 'history' | 'goalType' | 'channel' | 'profile'>): Promise<HintResponse | null> {
  const { scenario, score, history } = state
  let raw: string
  try {
    raw = await llm.generateJson({
      system: buildHintSystemPrompt(scenario, score, state),
      history: [],
      message: buildAdvisorMessage(scenario, history),
      jsonSchema: HINT_JSON_SCHEMA,
      accepts: (raw) => parseHint(raw) !== null,
    })
  } catch {
    return null
  }
  return parseHint(raw)
}
