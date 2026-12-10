// Luật game: hàm thuần, nguồn sự thật duy nhất (PRD §5). UI và server chỉ gọi lại.
import { GAME, type AiTurn, type Emotion, type GameStatus } from './contract'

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
export function parseAiTurn(raw: string): AiTurn | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null

  const { reply, delta, emotion } = data as Record<string, unknown>
  if (typeof reply !== 'string' || reply.trim() === '') return null

  return {
    reply: reply.trim(),
    delta: clampDelta(Number(delta)), // "-12" -> -12, "nhiều"/undefined -> NaN -> 0
    emotion: EMOTIONS.includes(emotion as Emotion) ? (emotion as Emotion) : 'angry',
  }
}
