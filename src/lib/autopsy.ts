import { AUTOPSY_LIMITS, type AutopsyRequest, type RehearsalState } from '../../shared/contract'
import type { ChatTurn } from './rehearsalTree'

/**
 * Body cho POST /api/rehearsal/autopsy (v3.0 W4).
 * Phiên có lưu: chỉ gửi sessionId, server tự đọc nhánh đang chọn.
 * Phiên không lưu: gửi các tin của người chơi trên nhánh đang hiện (màn đã bỏ nhánh cũ khi rẽ),
 * kèm mã lý do và delta của từng lượt để server chấm đúng như lúc chơi. Quá giới hạn thì giữ các tin mới nhất.
 */
export function buildAutopsyRequest(state: RehearsalState, turns: readonly ChatTurn[]): AutopsyRequest {
  const meta = { partnerName: state.partnerName, goalType: state.goalType, chatLang: state.chatLang, channel: state.channel }
  if (state.sessionId) return { sessionId: state.sessionId, ...meta }
  return {
    turns: turns.slice(-AUTOPSY_LIMITS.turns).map((t) => ({ text: t.user.slice(0, AUTOPSY_LIMITS.text), reasonCodes: [...t.reasonCodes], delta: t.delta })),
    ...meta,
  }
}
