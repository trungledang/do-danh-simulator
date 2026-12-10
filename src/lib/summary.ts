// Tổng kết ván từ reasons (issue #4): FE tự đếm, không cần backend. Không tính điểm.
import { reasonTone, type ReasonTone } from './reasons'

export function topReason(reasons: string[], tone: ReasonTone): { text: string; count: number } | null {
  const counts = new Map<string, number>()
  for (const raw of reasons) {
    const r = raw.trim()
    if (reasonTone(r) === tone) counts.set(r, (counts.get(r) ?? 0) + 1)
  }
  let best: { text: string; count: number } | null = null
  for (const [text, count] of counts) if (!best || count > best.count) best = { text, count }
  return best
}

export const guessedWish = (reasons: string[]) => reasons.some((r) => reasonTone(r) === 'wish')

export function titleForTurns(turnsUsed: number): string {
  if (turnsUsed <= 4) return 'Thánh dỗ 👑'
  if (turnsUsed <= 7) return 'Dỗ có nghề'
  return 'Suýt toang 😮‍💨'
}

export function resultShareText(r: {
  status: 'won' | 'lost'
  partnerName: string
  turnsUsed: number
  score: number
}): string {
  return r.status === 'won'
    ? `${titleForTurns(r.turnsUsed)} · Mình đã dỗ ${r.partnerName} thành công sau ${r.turnsUsed} lượt 💯 #DỗDànhSimulator`
    : `Mình bị ${r.partnerName} block 🚫 sau ${r.turnsUsed} lượt (điểm ${r.score}/100). Ai dỗ giỏi hơn không? #DỗDànhSimulator`
}
