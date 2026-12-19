import type { ReactNode } from 'react'
import { GAME, type Emotion } from '../../shared/contract'
import { fill } from '../i18n'
import { EMOTIONS } from '../lib/emotion'
import { useDictionary } from '../lib/uiLang'

interface Props {
  turnsUsed: number
  score: number
  /** emotion LẤY TỪ RESPONSE (backend tính), không tự chia ngưỡng ở FE */
  emotion: Emotion
  /** delta của lượt vừa rồi; undefined thì không hiện badge */
  delta?: number
  /** đổi key mỗi lượt để animation delta chạy lại */
  deltaKey?: number
  /** viền nổi khi hướng dẫn đang nói về thanh điểm */
  isHighlighted?: boolean
  /** thay dòng "Lượt x/10" (phòng tập v3: kiên nhẫn hoặc chế độ Tự do) */
  subtitle?: ReactNode
  label?: string
}

export default function ForgivenessBar({ turnsUsed, score, emotion, delta, deltaKey, isHighlighted, subtitle, label }: Props) {
  const style = EMOTIONS[emotion]
  const t = useDictionary().common
  const width = Math.max(0, Math.min(100, score))

  return (
    <div className={`rounded-card bg-card px-4 pt-3 pb-4 shadow-card ${isHighlighted ? 'ring-4 ring-primary' : ''}`}>
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span id="forgiveness-label" className="text-base font-bold text-ink">
            {label ?? t.forgiveness}
          </span>
          <span className="text-sm font-semibold text-ink-muted">{subtitle ?? fill(t.turnOf, { used: turnsUsed, max: GAME.MAX_TURNS })}</span>
        </div>
        <span data-testid="score-row" className="flex items-baseline gap-2">
          {delta !== undefined && (
            <span
              key={deltaKey}
              aria-live="polite"
              className={`self-center rounded-chip px-3 py-0.5 text-sm font-bold text-on-primary motion-safe:animate-delta-float ${
                delta >= 0 ? 'bg-emotion-happy' : 'bg-emotion-furious'
              }`}
            >
              {delta >= 0 ? `+${delta}` : `−${Math.abs(delta)}`}
            </span>
          )}
          <span className="text-3xl font-extrabold text-ink">
            {score}
            <span className="text-base font-semibold text-ink-muted">/100</span>
          </span>
        </span>
      </div>
      <div className="mt-2">
        <div
          role="progressbar"
          aria-labelledby="forgiveness-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={score}
          aria-valuetext={fill(t.scoreValue, { score, emotion: t.emotions[emotion] })}
          className="h-4 overflow-hidden rounded-chip bg-track"
        >
          <div
            data-testid="bar-fill"
            className={`h-full rounded-chip ${style.bg} motion-safe:transition-all motion-safe:duration-400`}
            style={{ width: `${width}%` }}
          />
        </div>
      </div>
    </div>
  )
}
