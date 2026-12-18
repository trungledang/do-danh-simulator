import { useState } from 'react'
import type { ChatMessage, HintResponse } from '../../shared/contract'
import { postHint } from '../lib/api'
import { hasStatus } from '../lib/apiError'
import { ICON_BUTTON, TEXT_BUTTON } from '../lib/buttonStyles'
import { useDictionary } from '../lib/uiLang'

interface Props {
  scenarioId: string
  /** ván do server giữ: server tự biết điểm và hội thoại */
  gameId?: string
  history: ChatMessage[]
  score: number
  /** khoá khi đang chờ AI trả lời lượt chat */
  disabled?: boolean
  /** viền nổi khi hướng dẫn đang nói về Quân sư */
  isHighlighted?: boolean
  onAsk?: () => void
  /** điền gợi ý vào ô nhập (không tự gửi, không tính lượt) */
  onUse: (suggestion: string) => void
}

type State = { kind: 'closed' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; hint: HintResponse }

/**
 * Quân sư (issue #3 mục 4): mặc định thu gọn, lối vào duy nhất là nút 💡 ở composer.
 * Đặt trong một khung `relative`: card mở ra phía trên composer.
 */
export default function HintPanel({ scenarioId, gameId, history, score, disabled, isHighlighted, onAsk, onUse }: Props) {
  const dict = useDictionary()
  const t = dict.game.hint
  const [state, setState] = useState<State>({ kind: 'closed' })
  const open = state.kind !== 'closed'

  function ask() {
    onAsk?.()
    setState({ kind: 'loading' })
    postHint(gameId ? { gameId } : { scenarioId, history, score })
      .then((hint) => setState({ kind: 'ready', hint }))
      .catch((err: unknown) =>
        setState({ kind: 'error', message: hasStatus(err, 401, 404, 429) ? err.message : t.busy }),
      )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => (open ? setState({ kind: 'closed' }) : ask())}
        disabled={disabled}
        aria-expanded={open}
        aria-label={t.ask}
        title={t.ask}
        className={`grid size-11 shrink-0 place-items-center rounded-chip text-xl shadow-card transition-colors enabled:hover:bg-primary-soft disabled:opacity-50 ${
          open ? 'bg-primary-soft' : 'bg-card'
        } ${isHighlighted ? 'ring-4 ring-primary' : ''}`}
      >
        💡
      </button>

      {open && (
        <section
          aria-label={t.title}
          className="absolute inset-x-4 bottom-full mb-2 flex flex-col gap-3 rounded-card bg-card p-4 text-left shadow-card"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">💡 {t.title}</h2>
            <button
              type="button"
              onClick={() => setState({ kind: 'closed' })}
              aria-label={t.close}
              className={ICON_BUTTON}
            >
              ✕
            </button>
          </div>

          {state.kind === 'loading' && (
            <p role="status" className="text-sm text-ink-muted motion-safe:animate-pulse">
              {t.thinking}
            </p>
          )}

          {state.kind === 'error' && (
            <div className="flex items-center justify-between gap-3">
              <p role="alert" className="text-sm text-emotion-furious">
                {state.message}
              </p>
              <button type="button" onClick={ask} className={TEXT_BUTTON}>
                {dict.common.retry}
              </button>
            </div>
          )}

          {state.kind === 'ready' && (
            <>
              <p data-content className="rounded-input bg-surface-low px-4 py-3 text-base text-ink italic">
                “{state.hint.suggestion}”
              </p>
              <p data-content className="text-sm text-ink-muted">
                {state.hint.why}
              </p>
              <button
                type="button"
                onClick={() => {
                  onUse(state.hint.suggestion)
                  setState({ kind: 'closed' })
                }}
                className="min-h-11 rounded-input bg-primary-soft px-4 font-bold text-primary transition-colors hover:bg-primary-soft-hover"
              >
                {t.use}
              </button>
            </>
          )}
        </section>
      )}
    </>
  )
}
