import { GAME, type SavedGame, type Scenario } from '../../shared/contract'
import { PRIMARY_BUTTON } from '../lib/buttonStyles'

interface Props {
  scenario: Scenario
  game: SavedGame
  onResume: () => void
}

/** Ván đang dở, nằm trên cùng màn chọn kịch bản. */
export default function ResumeCard({ scenario, game, onResume }: Props) {
  return (
    <section aria-label="Ván đang dở" className="flex flex-col gap-3 rounded-card bg-primary-soft p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-chip bg-card text-2xl">
          {scenario.emoji}
        </span>
        <div>
          <h2 className="text-base font-bold text-ink">{scenario.partnerName} vẫn đang chờ bạn</h2>
          <p className="text-sm text-ink-muted">
            Lượt {game.turnsUsed}/{GAME.MAX_TURNS}, điểm tha thứ {game.score}/{GAME.WIN_SCORE}
          </p>
        </div>
      </div>
      <button type="button" onClick={onResume} className={PRIMARY_BUTTON}>
        Chơi tiếp
      </button>
    </section>
  )
}
