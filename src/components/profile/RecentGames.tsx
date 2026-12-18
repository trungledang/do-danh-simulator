import type { FinishedGame } from '../../../shared/contract'
import { findScenario } from '../../../shared/scenarios'
import { fill, uiText } from '../../i18n'
import { relativeDay } from '../../lib/relativeDay'
import { useUiLang } from '../../lib/uiLang'

/** Mới nhất trước. Server không giữ nội dung chat của ván đã xong nên ở đây chỉ có kết quả. */
export default function RecentGames({ games }: { games: FinishedGame[] }) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const t = dict.account.profile
  return (
    <ul className="divide-y divide-track rounded-card bg-card shadow-card">
      {games.map((game) => {
        const scenario = findScenario(game.scenarioId)
        const hasWon = game.status === 'won'
        return (
          <li key={game.endedAt} className="flex items-center gap-3 px-4 py-3">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-chip bg-primary-soft text-xl">
              {scenario?.emoji ?? '💬'}
            </span>
            <div className="min-w-0 flex-1">
              {scenario ? (
                <p lang={scenario.chatLang ?? 'vi'} className="text-base font-bold text-ink">
                  {scenario.partnerName}
                </p>
              ) : (
                <p className="text-base font-bold text-ink">{t.oldCharacter}</p>
              )}
              <p className="text-sm text-ink-muted">
                {fill(t.recentLine, {
                  turns: game.turnsUsed,
                  level: dict.practice.difficulties[game.difficulty].toLowerCase(),
                  when: relativeDay(game.endedAt, undefined, uiLang),
                })}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-chip px-3 py-0.5 text-sm font-semibold ${
                hasWon ? 'bg-emotion-happy-soft text-emotion-happy' : 'bg-emotion-furious-soft text-emotion-furious'
              }`}
            >
              {hasWon ? t.forgiven : t.blocked}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
