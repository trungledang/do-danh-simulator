// W4 (F64): nhân vật đã block người chơi chưa, để màn chat khoá khung nhập kiểu diegetic.
import { GAME, type GameStatus, type RehearsalStatus } from '../../shared/contract'
import type { ReasonCode } from '../../shared/reasonCodes'

/**
 * Ván chat 10 lượt: mọi kết cục thua đều là bị block (màn kết quả ghi "Bạn đã bị … block").
 * Phòng tập: thua vì hết kiên nhẫn chỉ là "chưa nguôi"; bị block khi câu quá đáng (INSTANT_BLOCK) hoặc điểm về 0.
 */
export function isBlockedEnding(
  turn: { status: GameStatus | RehearsalStatus; score: number; reasonCodes?: readonly ReasonCode[] },
  kind: 'game' | 'rehearsal',
): boolean {
  if (turn.status !== 'lost') return false
  if (kind === 'game') return true
  return (turn.reasonCodes ?? []).includes('INSTANT_BLOCK') || turn.score <= GAME.LOSE_SCORE
}
