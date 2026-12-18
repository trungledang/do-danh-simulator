import { GAME, type SavedGame, type Scenario } from '../../shared/contract'
import { fill } from '../i18n'
import { PRIMARY_BUTTON } from '../lib/buttonStyles'
import { useDictionary } from '../lib/uiLang'

interface Props {
  scenario: Scenario
  game: SavedGame
  onResume: () => void
}

/** Ván đang dở, nằm trên cùng màn chọn kịch bản. */
export default function ResumeCard({ scenario, game, onResume }: Props) {
  const t = useDictionary().game.picker
  return (
    <section aria-label={t.resumeLabel} className="flex flex-col gap-3 rounded-card bg-primary-soft p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-chip bg-card text-2xl">
          {scenario.emoji}
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold break-words text-ink">{fill(t.resumeTitle, { name: scenario.partnerName })}</h2>
          <p className="text-sm text-ink-muted">
            {fill(t.resumeProgress, { used: game.turnsUsed, max: GAME.MAX_TURNS, score: game.score, win: GAME.WIN_SCORE })}
          </p>
        </div>
      </div>
      <button type="button" onClick={onResume} className={PRIMARY_BUTTON}>
        {t.resume}
      </button>
    </section>
  )
}
