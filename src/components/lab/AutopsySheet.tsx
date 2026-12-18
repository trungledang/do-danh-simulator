import { useCallback, useEffect, useRef, useState } from 'react'
import type { AutopsyRequest, AutopsyResponse, AutopsyTurn } from '../../../shared/contract'
import { fill, labText, type UiLang } from '../../i18n'
import { errorMessage } from '../../lib/apiError'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { createNote, getAutopsy } from '../../lib/labApi'
import { rewriteNote } from '../../lib/labNotes'
import { noteErrorMessage } from '../../lib/noteError'
import Sheet from '../Sheet'
import { SMALL_BUTTON, VERDICT_STYLE } from './labStyles'

interface Props {
  /** body đã dựng sẵn (buildAutopsyRequest): sessionId hoặc các tin của nhánh đang hiện */
  request: AutopsyRequest
  uiLang?: UiLang
  /** "Lưu vào sổ tay" chỉ có khi đã đăng nhập */
  isLoggedIn: boolean
  /** phiên tập với người quen: câu lưu vào sổ tay gắn với hồ sơ đó */
  dossierId?: string
  onClose: () => void
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; result: AutopsyResponse }
type SaveState = { status: 'saving' } | { status: 'saved' } | { status: 'error'; message: string }

const COPIED_MS = 2000
const hasRewrite = (turn: AutopsyTurn): turn is AutopsyTurn & { rewrite: string } => typeof turn.rewrite === 'string' && turn.rewrite.trim() !== ''

/**
 * Phân tích sau trận (v3.0 W4, F66): bài học chính ở trên, rồi từng tin của người chơi với đánh giá
 * (ký hiệu + chữ), nguyên lý tâm lý, vì sao, và câu viết lại giữ giọng người chơi (Chép, Lưu vào sổ tay).
 */
export default function AutopsySheet({ request, uiLang = 'vi', isLoggedIn, dossierId, onClose }: Props) {
  const t = labText(uiLang)
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [copied, setCopied] = useState<number | null>(null)
  const [copyError, setCopyError] = useState('')
  const [saves, setSaves] = useState<Record<number, SaveState>>({})
  const requestRef = useRef(request) // chỉ phân tích bản lúc mở sheet, không gọi lại khi màn chat vẽ lại
  const alive = useRef(true)
  const canCopy = typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function'

  const fetchAutopsy = useCallback(() => {
    getAutopsy(requestRef.current).then(
      (result) => {
        if (alive.current) setLoad({ kind: 'ready', result })
      },
      (err: unknown) => {
        if (alive.current) setLoad({ kind: 'error', message: errorMessage(err) })
      },
    )
  }, [])

  useEffect(() => {
    alive.current = true
    fetchAutopsy()
    return () => {
      alive.current = false
    }
  }, [fetchAutopsy])

  useEffect(() => {
    if (copied === null) return
    const timer = setTimeout(() => setCopied(null), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  function retry() {
    setLoad({ kind: 'loading' })
    fetchAutopsy()
  }

  async function copy(text: string, index: number) {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(index)
    } catch {
      setCopyError(t.common.copyFailed)
    }
  }

  async function save(turn: AutopsyTurn & { rewrite: string }) {
    setSaves((s) => ({ ...s, [turn.index]: { status: 'saving' } }))
    try {
      await createNote(rewriteNote(turn, t.principles[turn.principle] ?? '', dossierId))
      setSaves((s) => ({ ...s, [turn.index]: { status: 'saved' } }))
    } catch (err) {
      setSaves((s) => ({ ...s, [turn.index]: { status: 'error', message: noteErrorMessage(err, t.common) } }))
    }
  }

  return (
    <Sheet title={t.autopsy.title} onClose={onClose}>
      {load.kind === 'loading' && (
        <div role="status" aria-label={t.autopsy.loading} className="flex flex-col gap-3">
          <p className="text-base text-ink-muted">{t.autopsy.loading}</p>
          {[0, 1].map((i) => (
            <div key={i} className="h-28 rounded-card bg-surface-high motion-safe:animate-pulse" />
          ))}
        </div>
      )}

      {load.kind === 'error' && (
        <div className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center shadow-card">
          <p role="alert" className="text-base text-danger">
            😵 {load.message}
          </p>
          <button type="button" onClick={retry} className={PRIMARY_BUTTON}>
            {t.common.retry}
          </button>
        </div>
      )}

      {load.kind === 'ready' && (
        <div className="flex flex-col gap-4">
          {load.result.keyLesson && (
            <section aria-labelledby="autopsy-lesson" className="flex flex-col gap-1 rounded-card bg-primary-soft px-4 py-3">
              <h3 id="autopsy-lesson" className="text-base font-bold text-ink">
                <span aria-hidden="true">🎯 </span>
                {t.autopsy.keyLesson}
              </h3>
              <p className="text-base text-ink">{load.result.keyLesson}</p>
            </section>
          )}
          {load.result.isPartial && (
            <p role="status" className="rounded-card bg-surface-low px-4 py-3 text-sm text-ink-muted">
              {t.autopsy.partial}
            </p>
          )}
          {load.result.turns.length === 0 ? (
            <p className="rounded-card bg-card p-6 text-center text-base text-ink-muted shadow-card">{t.autopsy.empty}</p>
          ) : (
            <ol aria-label={t.autopsy.title} className="flex flex-col gap-3">
              {load.result.turns.map((turn) => {
                const verdict = t.verdicts[turn.verdict] ?? t.verdicts.mixed
                const n = turn.index + 1
                const saveState = saves[turn.index]
                return (
                  <li key={turn.index}>
                    <article
                      aria-label={`${fill(t.autopsy.turn, { n })}: ${verdict.label}`}
                      data-verdict={turn.verdict}
                      className="flex flex-col gap-2 rounded-card bg-card p-4 shadow-card"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink-muted">{fill(t.autopsy.turn, { n })}</span>
                        <span className={`rounded-chip px-2.5 py-0.5 text-sm font-bold ${VERDICT_STYLE[turn.verdict] ?? VERDICT_STYLE.mixed}`}>
                          <span aria-hidden="true">{verdict.icon} </span>
                          {verdict.label}
                        </span>
                      </div>
                      <blockquote className="border-l-4 border-track pl-3 text-base break-words whitespace-pre-wrap text-ink">{turn.text}</blockquote>
                      <p className="text-sm text-ink">
                        <span className="font-semibold">{t.autopsy.principle}:</span> {t.principles[turn.principle] ?? turn.principle}
                      </p>
                      {turn.why && (
                        <p className="text-sm text-ink">
                          <span className="font-semibold">{t.autopsy.why}:</span> {turn.why}
                        </p>
                      )}
                      {hasRewrite(turn) && (
                        <div className="flex flex-col gap-1 rounded-input bg-emotion-happy-soft px-3 py-2">
                          <p className="text-sm font-bold text-emotion-happy">
                            <span aria-hidden="true">✓ </span>
                            {t.autopsy.rewrite}
                          </p>
                          <p className="text-base break-words whitespace-pre-wrap text-ink">{turn.rewrite}</p>
                          <div className="flex flex-wrap gap-1">
                            {canCopy && (
                              <button type="button" onClick={() => void copy(turn.rewrite, turn.index)} className={SMALL_BUTTON}>
                                {copied === turn.index ? t.common.copied : t.common.copy}
                              </button>
                            )}
                            {isLoggedIn && (
                              <button
                                type="button"
                                onClick={() => void save(turn)}
                                disabled={saveState?.status === 'saving' || saveState?.status === 'saved'}
                                aria-label={fill(t.autopsy.saveAria, { n })}
                                className={SMALL_BUTTON}
                              >
                                {saveState?.status === 'saved' ? t.common.saved : t.common.saveToNotebook}
                              </button>
                            )}
                          </div>
                          {saveState?.status === 'error' && (
                            <p role="alert" className="text-sm font-semibold text-danger">
                              ⚠️ {saveState.message}
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  </li>
                )
              })}
            </ol>
          )}
          {copyError && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {copyError}
            </p>
          )}
          <p aria-live="polite" className="sr-only">
            {copied !== null ? t.common.copied : ''}
          </p>
        </div>
      )}
    </Sheet>
  )
}
