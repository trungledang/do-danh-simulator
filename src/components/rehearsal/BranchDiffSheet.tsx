import { useEffect, useState } from 'react'
import type { ChatLang } from '../../../shared/contract'
import { errorMessage } from '../../lib/apiError'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { displayReasons, reasonTone, type ReasonTone } from '../../lib/reasons'
import type { BranchComparison, BranchSide } from '../../lib/rehearsalTree'
import Sheet from '../Sheet'
import { fill } from '../../i18n'
import { useDictionary, useUiLang } from '../../lib/uiLang'

interface Props {
  partnerName: string
  chatLang: ChatLang
  /** phiên có lưu đọc từ cây trên server; phiên không lưu trả ngay từ lịch sử trên máy */
  load: () => Promise<BranchComparison>
  onDraft: (message: string, subject?: string) => void
  onClose: () => void
}

const CHIP: Record<ReasonTone, string> = {
  good: 'bg-emotion-happy-soft text-emotion-happy',
  neutral: 'bg-surface-high text-ink-muted',
  bad: 'bg-emotion-furious-soft text-emotion-furious',
  wish: 'bg-primary-soft text-primary font-bold',
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

function Side({ title, side, partnerName, chatLang, onDraft }: Pick<Props, 'partnerName' | 'chatLang' | 'onDraft'> & { title: string; side: BranchSide }) {
  const uiLang = useUiLang()
  const dict = useDictionary()
  const reasons = displayReasons({ reasonCodes: side.reasonCodes }, { uiLang, chatLang }) ?? []
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-ink">{title}</h3>
        <span
          className={`rounded-chip px-3 py-0.5 text-sm font-bold text-on-primary ${side.delta >= 0 ? 'bg-emotion-happy' : 'bg-emotion-furious'}`}
        >
          {fill(dict.rehearsal.diff.points, { delta: signed(side.delta) })}
        </span>
      </div>
      <p data-content className="self-end rounded-bubble rounded-br-bubble-tail bg-bubble-user px-bubble-x py-2 text-base whitespace-pre-wrap text-on-bubble-user">
        <span className="sr-only">{dict.common.youPrefix}</span>
        {side.subject && <span className="block font-bold">{side.subject}</span>}
        {side.message}
      </p>
      <div data-content className="flex flex-col items-start gap-1">
        {side.replies.map((r, i) => (
          <p key={i} className="rounded-bubble bg-surface-low px-4 py-2 text-base whitespace-pre-wrap text-ink">
            {i === 0 && <span className="sr-only">{partnerName}: </span>}
            {r}
          </p>
        ))}
      </div>
      <p className="text-sm font-semibold text-ink-muted">{fill(dict.rehearsal.diff.after, { score: side.score })}</p>
      {reasons.length > 0 && (
        <ul aria-label={dict.common.reasonsLabel} className="flex flex-wrap gap-1.5">
          {reasons.map((r, i) => (
            <li key={i} className={`rounded-chip px-2.5 py-0.5 text-sm font-semibold ${CHIP[reasonTone(r)]}`}>
              {r}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="min-h-11 self-end rounded-chip bg-primary-soft px-4 text-sm font-bold text-primary hover:bg-primary-soft-hover" onClick={() => onDraft(side.message, side.subject)}>
        {dict.rehearsal.diff.draft}
      </button>
    </section>
  )
}

/** So sánh nhánh cũ và nhánh mới từ chỗ rẽ: câu A và câu B, nhân vật trả lời gì, được/mất bao nhiêu và vì sao. */
export default function BranchDiffSheet({ partnerName, chatLang, load, onDraft, onClose }: Props) {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: BranchComparison }>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const dict = useDictionary()
  const t = dict.rehearsal.diff

  useEffect(() => {
    let isStale = false
    load().then(
      (data) => !isStale && setState({ kind: 'ready', data }),
      (err: unknown) => !isStale && setState({ kind: 'error', message: errorMessage(err) }),
    )
    return () => {
      isStale = true
    }
  }, [load, attempt])

  const identical = state.kind === 'ready' && state.data.current.message === state.data.previous.message
    && (state.data.current.subject ?? '') === (state.data.previous.subject ?? '')
  const gap = state.kind === 'ready' ? state.data.current.delta - state.data.previous.delta : 0

  return (
    <Sheet title={t.title} onClose={onClose}>
      {state.kind === 'loading' && (
        <div role="status" aria-label={t.loading} className="flex flex-col gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-40 rounded-card bg-surface-high motion-safe:animate-pulse" />
          ))}
        </div>
      )}
      {state.kind === 'error' && (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-base text-danger">
            😵 {state.message}
          </p>
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => {
              setState({ kind: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            {dict.common.reload}
          </button>
        </div>
      )}
      {state.kind === 'ready' && (
        <div className="flex flex-col gap-4">
          <p className="text-base text-ink">
            {identical ? t.identical : gap > 0 ? fill(t.newBetter, { gap }) : gap < 0 ? fill(t.oldBetter, { gap: Math.abs(gap) }) : t.same}
          </p>
          {!identical && <p className="text-sm text-ink-muted">{t.caution}</p>}
          <Side title={t.previous} side={state.data.previous} partnerName={partnerName} chatLang={chatLang} onDraft={onDraft} />
          <Side title={t.current} side={state.data.current} partnerName={partnerName} chatLang={chatLang} onDraft={onDraft} />
        </div>
      )}
    </Sheet>
  )
}
