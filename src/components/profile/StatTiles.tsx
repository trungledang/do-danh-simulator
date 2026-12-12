import type { PlayerStats } from '../../../shared/contract'

/** Bốn con số của người chơi. Chỉ hiện khi đã chơi ít nhất một ván. */
export default function StatTiles({ stats }: { stats: PlayerStats }) {
  const winRate = Math.round((stats.won / stats.played) * 100)
  const tiles = [
    { label: 'Số ván', value: String(stats.played), note: `thắng ${stats.won}` },
    { label: 'Tỉ lệ thắng', value: `${winRate}%`, note: `thua ${stats.played - stats.won}` },
    { label: 'Chuỗi thắng', value: String(stats.currentStreak), note: `dài nhất ${stats.bestStreak}` },
    { label: 'Thắng nhanh nhất', value: stats.fastestWinTurns === null ? 'Chưa có' : `${stats.fastestWinTurns} lượt`, note: '' },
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
