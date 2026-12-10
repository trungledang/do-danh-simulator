// Luật game: hàm thuần, nguồn sự thật duy nhất (PRD §5). UI và server chỉ gọi lại.
import { GAME, type AiTurn, type Emotion, type GameStatus, type HintResponse } from './contract'

const EMOTIONS: readonly Emotion[] = ['furious', 'angry', 'sulky', 'softening', 'happy']

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function clampDelta(delta: number): number {
  if (Number.isNaN(delta)) return 0
  return clamp(Math.round(delta), -GAME.MAX_DELTA, GAME.MAX_DELTA)
}

export function applyTurn(score: number, delta: number): number {
  return clamp(score + clampDelta(delta), GAME.LOSE_SCORE, GAME.WIN_SCORE)
}

export function getStatus(score: number, turnsUsed: number): GameStatus {
  if (score >= GAME.WIN_SCORE) return 'won'
  if (score <= GAME.LOSE_SCORE || turnsUsed >= GAME.MAX_TURNS) return 'lost'
  return 'playing'
}

// Output của LLM là dữ liệu chưa tin cậy: không bao giờ throw, hỏng thì trả null.
function parseJsonObject(raw: string): Record<string, unknown> | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    const data: unknown = JSON.parse(text)
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function parseAiTurn(raw: string): AiTurn | null {
  const data = parseJsonObject(raw)
  if (!data) return null

  const { reply, delta, emotion } = data
  if (typeof reply !== 'string' || reply.trim() === '') return null

  return {
    reply: reply.trim(),
    delta: clampDelta(Number(delta)), // "-12" -> -12, "nhiều"/undefined -> NaN -> 0
    emotion: EMOTIONS.includes(emotion as Emotion) ? (emotion as Emotion) : 'angry',
  }
}

// Output Quân sư: hỏng hoặc thiếu suggestion -> null.
export function parseHint(raw: string): HintResponse | null {
  const data = parseJsonObject(raw)
  if (!data) return null
  const { suggestion, why } = data
  if (typeof suggestion !== 'string' || suggestion.trim() === '') return null
  return { suggestion: suggestion.trim(), why: typeof why === 'string' ? why.trim() : '' }
}
