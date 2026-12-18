import type { BadgeId } from '../../../shared/contract'
import { BADGES } from '../../../shared/stats'
import { uiText } from '../../i18n'
import { badgeText } from '../../lib/badges'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  /** huy hiệu đã đạt */
  earned: BadgeId[]
}

export default function BadgeList({ earned }: Props) {
  const uiLang = useUiLang()
  const t = uiText(uiLang).account.profile
  return (
    <ul className="grid grid-cols-2 gap-3">
      {BADGES.map(({ id, emoji }) => {
        const { name, howTo } = badgeText(id, uiLang)
        const isEarned = earned.includes(id)
        return (
          <li
            key={id}
            className={`flex flex-col items-center gap-1 rounded-card p-4 text-center ${isEarned ? 'bg-card shadow-card' : 'bg-surface-low'}`}
          >
            <span aria-hidden="true" className={`text-3xl ${isEarned ? '' : 'opacity-40 grayscale'}`}>
              {emoji}
            </span>
            <span className="text-base font-bold text-ink">{name}</span>
            <span className="text-sm text-ink-muted">{howTo}</span>
            <span className={`text-sm font-semibold ${isEarned ? 'text-emotion-happy' : 'text-ink-muted'}`}>
              {isEarned ? t.earned : t.notEarned}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
