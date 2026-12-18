import { useEffect, useState } from 'react'
import type { GameSettings } from '../../../shared/contract'
import { fill, uiText } from '../../i18n'
import { TEXT_BUTTON } from '../../lib/buttonStyles'
import { privacyVault, type VaultEntry } from '../../lib/privacyVault'
import { displayReasons } from '../../lib/reasons'
import { useUiLang } from '../../lib/uiLang'
import ChatBubble from '../ChatBubble'
import Sheet from '../Sheet'

interface Props {
  /** hạn giữ hiện tại, để nói thật khi nào kho tự xoá */
  ttlHours: GameSettings['localTtlHours']
  onClose: () => void
}

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; entries: VaultEntry[] }

const ROW =
  'flex min-h-14 w-full items-center gap-3 rounded-card bg-card px-4 py-3 text-left ring-primary transition hover:ring-2 focus-visible:outline-2 focus-visible:outline-primary'

/**
 * W4 (F65): đọc lại các phiên tập không lưu vào tài khoản, chép trong kho riêng tư của trình duyệt này.
 * Chỉ đọc: không có token nên không tập tiếp được, và màn nói rõ điều đó.
 */
export default function LocalHistorySheet({ ttlHours, onClose }: Props) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const text = dict.privacy
  const ttl = dict.settings.localTtl.options[ttlHours]
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    let isStale = false
    privacyVault.list().then(
      (entries) => !isStale && setState({ kind: 'ready', entries }),
      () => !isStale && setState({ kind: 'error' }),
    )
    return () => {
      isStale = true
    }
  }, [])

  const opened = state.kind === 'ready' ? state.entries.find((e) => e.id === openId) : undefined
  const savedAt = (e: VaultEntry) =>
    new Date(e.savedAt).toLocaleString(uiLang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })

  return (
    <Sheet title={opened ? `${opened.avatar ?? '🙂'} ${opened.partnerName}` : text.historyTitle} onClose={onClose}>
      {opened ? (
        <div className="flex flex-col gap-3">
          <button type="button" onClick={() => setOpenId(null)} className={`-ml-4 self-start ${TEXT_BUTTON}`}>
            {text.historyBack}
          </button>
          <p className="text-sm text-ink-muted">
            {savedAt(opened)} · {text.historyStatuses[opened.status]}
          </p>
          <ol aria-label={text.transcriptLabel} className="flex flex-col gap-3">
            {opened.context?.map((m, i) => (
              <ChatBubble key={`c${i}`} role={m.role} text={m.text} />
            ))}
            {opened.opening && <ChatBubble role="partner" text={opened.opening} />}
            {opened.turns.map((t, i) => [
              <ChatBubble key={`u${i}`} role="user" text={t.subject ? `${t.subject}\n\n${t.user}` : t.user} />,
              t.replies.length > 0 && (
                <ChatBubble
                  key={`p${i}`}
                  role="partner"
                  text={t.replies.join('\n')}
                  reasons={displayReasons({ reasonCodes: t.reasonCodes }, { uiLang, chatLang: opened.chatLang })}
                />
              ),
            ])}
          </ol>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-muted">{fill(text.historyNote, { ttl })}</p>
          {state.kind === 'loading' && (
            <p role="status" className="text-base text-ink-muted">
              {text.historyLoading}
            </p>
          )}
          {state.kind === 'error' && (
            <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
              ⚠️ {text.historyError}
            </p>
          )}
          {state.kind === 'ready' && state.entries.length === 0 && <p className="text-base text-ink-muted">{text.historyEmpty}</p>}
          {state.kind === 'ready' && state.entries.length > 0 && (
            <ul className="flex flex-col gap-2">
              {state.entries.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setOpenId(e.id)} className={ROW}>
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-input bg-primary-soft text-xl">
                      {e.avatar ?? '🙂'}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-base font-semibold text-ink">{e.partnerName}</span>
                      <span className="text-sm text-ink-muted">
                        {savedAt(e)} · {fill(text.historyTurns, { turns: e.turns.length })} · {text.historyStatuses[e.status]}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  )
}
