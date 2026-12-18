import { FAST_WIN_TURNS, LOSSES_FOR_EXPERT } from '../../shared/stats'
import type { BadgeId } from '../../shared/contract'
import { fill, uiText, type UiLang } from '../i18n'

/** F67: tên và cách đạt huy hiệu theo ngôn ngữ giao diện (emoji và luật vẫn ở shared/stats.ts). */
export function badgeText(id: BadgeId, lang: UiLang): { name: string; howTo: string } {
  const { name, howTo } = uiText(lang).game.badges[id]
  return { name, howTo: fill(howTo, { turns: FAST_WIN_TURNS, losses: LOSSES_FOR_EXPERT }) }
}
