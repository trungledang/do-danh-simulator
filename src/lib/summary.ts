// Tổng kết ván từ reasons (issue #4): FE tự đếm, không cần backend. Không tính điểm.
import { fill, uiText, type UiLang } from '../i18n'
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

export function titleForTurns(turnsUsed: number, lang: UiLang = 'vi'): string {
  const titles = uiText(lang).game.titles
  if (turnsUsed <= 4) return titles.fast
  if (turnsUsed <= 7) return titles.good
  return titles.close
}

export function resultShareText(r: {
  status: 'won' | 'lost'
  partnerName: string
  turnsUsed: number
  score: number
}, lang: UiLang = 'vi'): string {
  const share = uiText(lang).game.share
  const values = { title: titleForTurns(r.turnsUsed, lang), name: r.partnerName, turns: r.turnsUsed, score: r.score }
  return fill(r.status === 'won' ? share.won : share.lost, values)
}
