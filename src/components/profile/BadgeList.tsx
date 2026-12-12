import type { BadgeId } from '../../../shared/contract'
import { BADGES } from '../../../shared/stats'

interface Props {
  /** huy hiệu đã đạt */
  earned: BadgeId[]
}

export default function BadgeList({ earned }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-3">
      {BADGES.map(({ id, emoji, name, howTo }) => {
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
              {isEarned ? '✓ Đã đạt' : 'Chưa đạt'}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
