import { useState } from 'react'
import type { PlaybookCard } from '../../../shared/contract'
import { PLAYBOOK } from '../../../shared/playbook'
import { fill, labText, type UiLang } from '../../i18n'
import { errorMessage } from '../../lib/apiError'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { createNote } from '../../lib/labApi'
import { playbookPinNote } from '../../lib/labNotes'
import { noteErrorMessage } from '../../lib/noteError'
import Sheet from '../Sheet'
import { BAD_LINE, GOOD_LINE, SMALL_BUTTON } from './labStyles'

interface Props {
  uiLang?: UiLang
  /** chỉ người đã đăng nhập mới Ghim được vào sổ tay */
  isLoggedIn: boolean
  /** "Thử áp dụng": mở phiên tập với kịch bản và mục tiêu của thẻ; ném lỗi thì sheet báo lỗi và giữ nguyên */
  onTry: (card: PlaybookCard) => Promise<void> | void
  onClose: () => void
}

type PinState = { status: 'saving' } | { status: 'saved' } | { status: 'error'; message: string }

/**
 * Thẻ chiêu 30 giây (v3.0 W4, F66): mở trong Sheet từ màn chọn kịch bản hoặc từ công cụ trong phòng tập.
 * Mỗi thẻ: câu sai (✗, đỏ), câu đỉnh (✓, xanh), cơ chế tâm lý, "Thử áp dụng" và (đã đăng nhập) "Ghim".
 */
export default function PlaybookSheet({ uiLang = 'vi', isLoggedIn, onTry, onClose }: Props) {
  const t = labText(uiLang)
  const [startingId, setStartingId] = useState<string | null>(null)
  const [tryError, setTryError] = useState('')
  const [pins, setPins] = useState<Record<string, PinState>>({})

  async function handleTry(card: PlaybookCard) {
    if (startingId) return
    setTryError('')
    setStartingId(card.id)
    try {
      await onTry(card)
    } catch (err) {
      setTryError(errorMessage(err))
    } finally {
      setStartingId(null)
    }
  }

  async function handlePin(card: PlaybookCard) {
    setPins((p) => ({ ...p, [card.id]: { status: 'saving' } }))
    try {
      await createNote(playbookPinNote(card, uiLang))
      setPins((p) => ({ ...p, [card.id]: { status: 'saved' } }))
    } catch (err) {
      setPins((p) => ({ ...p, [card.id]: { status: 'error', message: noteErrorMessage(err, t.common) } }))
    }
  }

  return (
    <Sheet title={t.playbook.title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-base text-ink-muted">{t.playbook.intro}</p>
        {tryError && (
          <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
            ⚠️ {tryError}
          </p>
        )}
        <ul aria-label={t.playbook.title} className="flex snap-y flex-col gap-4">
          {PLAYBOOK.map((card) => {
            const text = card[uiLang]
            const pin = pins[card.id]
            const titleId = `playbook-${card.id}`
            return (
              <li key={card.id} className="snap-start">
                <article aria-labelledby={titleId} className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-card">
                  <div className="flex flex-col gap-1">
                    <h3 id={titleId} className="text-base font-bold text-ink">
                      {text.title}
                    </h3>
                    <p className="text-sm text-ink-muted">
                      {t.principles[card.principle]} · {t.goals[card.goalType]}
                    </p>
                  </div>
                  <p className={`rounded-input px-3 py-2 text-base ${BAD_LINE}`}>
                    <span className="font-bold">
                      <span aria-hidden="true">✗ </span>
                      {t.playbook.bad}:
                    </span>{' '}
                    <span className="text-ink">{text.bad}</span>
                  </p>
                  <p className={`rounded-input px-3 py-2 text-base ${GOOD_LINE}`}>
                    <span className="font-bold">
                      <span aria-hidden="true">✓ </span>
                      {t.playbook.good}:
                    </span>{' '}
                    <span className="text-ink">{text.good}</span>
                  </p>
                  <p className="text-sm text-ink">
                    <span className="font-semibold">{t.playbook.mechanism}:</span> {text.mechanism}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTry(card)}
                      disabled={startingId !== null}
                      aria-label={fill(t.playbook.tryItAria, { title: text.title })}
                      className={`${PRIMARY_BUTTON} flex-1`}
                    >
                      {startingId === card.id ? t.playbook.starting : t.playbook.tryIt}
                    </button>
                    {isLoggedIn && (
                      <button
                        type="button"
                        onClick={() => void handlePin(card)}
                        disabled={pin?.status === 'saving' || pin?.status === 'saved'}
                        aria-label={fill(t.playbook.pinAria, { title: text.title })}
                        className={SMALL_BUTTON}
                      >
                        {pin?.status === 'saved' ? t.playbook.pinned : `📌 ${t.playbook.pin}`}
                      </button>
                    )}
                  </div>
                  {pin?.status === 'error' && (
                    <p role="alert" className="text-sm font-semibold text-danger">
                      ⚠️ {pin.message}
                    </p>
                  )}
                </article>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
