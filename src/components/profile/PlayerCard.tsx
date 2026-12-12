import type { Me } from '../../../shared/contract'
import { SECONDARY_BUTTON } from '../../lib/buttonStyles'
import { titleForTurns } from '../../lib/summary'

interface Props {
  user: Me
  /** null = chưa thắng ván nào */
  fastestWinTurns: number | null
  onEdit: () => void
}

export default function PlayerCard({ user, fastestWinTurns, onEdit }: Props) {
  return (
    <section aria-label="Người chơi" className="flex items-center gap-4 rounded-card bg-card p-4 shadow-card">
      <span aria-hidden="true" className="grid size-20 shrink-0 place-items-center rounded-chip bg-primary-soft text-5xl">
        {user.avatar}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <p className="text-xl font-bold wrap-anywhere text-ink">{user.displayName}</p>
        {fastestWinTurns !== null && (
          <p className="rounded-chip bg-primary-soft px-3 py-0.5 text-sm font-bold text-primary">
            {titleForTurns(fastestWinTurns)}
          </p>
        )}
      </div>
      <button type="button" onClick={onEdit} aria-label="Sửa hồ sơ" className={`shrink-0 ${SECONDARY_BUTTON}`}>
        Sửa
      </button>
    </section>
  )
}
