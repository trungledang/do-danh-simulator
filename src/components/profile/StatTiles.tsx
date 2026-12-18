import type { PlayerStats } from '../../../shared/contract'
import { fill, uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'

/** Bốn con số của người chơi. Chỉ hiện khi đã chơi ít nhất một ván. */
export default function StatTiles({ stats }: { stats: PlayerStats }) {
  const t = uiText(useUiLang()).account.profile
  const winRate = Math.round((stats.won / stats.played) * 100)
  const tiles = [
    { label: t.played, value: String(stats.played), note: fill(t.wonCount, { count: stats.won }) },
    { label: t.winRate, value: `${winRate}%`, note: fill(t.lostCount, { count: stats.played - stats.won }) },
    { label: t.streak, value: String(stats.currentStreak), note: fill(t.bestStreak, { count: stats.bestStreak }) },
    {
      label: t.fastest,
      value: stats.fastestWinTurns === null ? t.none : fill(t.turns, { turns: stats.fastestWinTurns }),
      note: '',
    },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3">
      {tiles.map(({ label, value, note }) => (
        <div key={label} className="flex flex-col rounded-card bg-card p-4 shadow-card">
          <dt className="text-sm text-ink-muted">{label}</dt>
          <dd className="text-3xl font-extrabold text-ink">{value}</dd>
          {note && <dd className="text-sm text-ink-muted">{note}</dd>}
        </div>
      ))}
    </dl>
  )
}
