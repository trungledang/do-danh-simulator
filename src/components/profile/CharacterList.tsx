import type { CharacterProgress } from '../../../shared/contract'
import { findScenario } from '../../../shared/scenarios'
import { fill, uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'

export default function CharacterList({ characters }: { characters: CharacterProgress[] }) {
  const t = uiText(useUiLang()).account.profile
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-2">
      {characters.map(({ scenarioId, won, fastestWinTurns }) => {
        const scenario = findScenario(scenarioId)
        if (!scenario) return null
        const hasWon = won > 0
        return (
          <li
            key={scenarioId}
            className={`flex flex-col items-center gap-1 rounded-card px-1 py-3 text-center ${
              hasWon ? 'bg-card shadow-card' : 'bg-surface-low'
            }`}
          >
            <span
              aria-hidden="true"
              className={`grid size-12 place-items-center rounded-chip bg-primary-soft text-2xl ${hasWon ? '' : 'opacity-40 grayscale'}`}
            >
              {scenario.emoji}
            </span>
            <span lang={scenario.chatLang ?? 'vi'} className="text-sm font-bold text-ink">
              {scenario.partnerName}
            </span>
            <span className={`text-sm ${hasWon ? 'font-semibold text-emotion-happy' : 'text-ink-muted'}`}>
              {hasWon ? fill(t.turns, { turns: fastestWinTurns ?? 0 }) : t.notWon}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
