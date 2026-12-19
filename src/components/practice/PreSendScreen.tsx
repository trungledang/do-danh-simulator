import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { EMAIL_LIMITS, PRESEND_LIMITS, type ChatLang, type PreSendImpact, type PreSendResponse, type RehearsalChannel, type RehearsalGoal } from '../../../shared/contract'
import { fill, uiText } from '../../i18n'
import { errorMessage } from '../../lib/apiError'
import { PRIMARY_BUTTON, SECONDARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { displayReasons, REASON_CHIP, reasonTone } from '../../lib/reasons'
import { checkPresend } from '../../lib/rehearsalApi'
import CountedField from '../dossier/CountedField'
import SafetyPanel from '../SafetyPanel'
import ScreenHeader from '../ScreenHeader'
import GoalPicker from './GoalPicker'
import ChoiceGroup from '../settings/ChoiceGroup'
import XRayLegend from '../xray/XRayLegend'
import XRayText from '../xray/XRayText'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  initial?: { message: string; subject?: string; goalType: RehearsalGoal; channel: RehearsalChannel; chatLang: ChatLang }
  onBack: () => void
  /** phòng tập giữ chữ đang sửa để lỡ đóng Sheet rồi mở lại không mất (F75) */
  onDraftChange?: (text: string) => void
  /** nút ⚙️ ở góc phải (W4: tới Panic Clear trong 2 lần chạm) */
  settingsButton?: ReactNode
}

/** Dòng dự báo: màu + ký hiệu + chữ, không chỉ dựa vào màu. */
const IMPACT_STYLE: Record<PreSendImpact, { icon: string; box: string }> = {
  good: { icon: '✓', box: 'bg-emotion-happy-soft text-emotion-happy' },
  mixed: { icon: '~', box: 'bg-caution-soft text-caution' },
  risky: { icon: '✗', box: 'bg-emotion-furious-soft text-emotion-furious' },
}

const COPIED_MS = 2000

/** Kết quả gắn với đúng chữ đã gửi đi soi, vì người chơi có thể sửa ô nháp sau đó. */
interface Checked {
  text: string
  chatLang: ChatLang
  result: PreSendResponse
}

/**
 * Kiểm tra tin trước khi gửi thật (v3.0 W3, F60): dán tin nháp → dự báo người nhận cảm thấy gì,
 * soi từng câu, tối đa 2 bản sửa nhẹ giữ giọng. Kết quả nằm ngay dưới form, một cột.
 */
export default function PreSendScreen({ onBack, settingsButton, initial, onDraftChange }: Props) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const text = dict.practice
  const t = dict.practiceUi.presend
  const [draft, setDraft] = useState(initial?.message ?? '')
  const [context, setContext] = useState('')
  const [channel, setChannel] = useState<RehearsalChannel>(initial?.channel ?? 'chat')
  const [goalType, setGoalType] = useState<RehearsalGoal>(initial?.goalType ?? 'apology')
  const [chatLang, setChatLang] = useState<ChatLang>(initial?.chatLang ?? uiLang)
  const [isChecking, setIsChecking] = useState(false)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState<Checked | null>(null)
  const [copied, setCopied] = useState<number | 'draft' | 'subject' | null>(null)
  const [copyError, setCopyError] = useState('')
  const [usedNotice, setUsedNotice] = useState('')
  const draftBox = useRef<HTMLDivElement>(null)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const trimmed = draft.trim()
  const canCheck = !isChecking && trimmed.length >= PRESEND_LIMITS.minText && trimmed.length <= PRESEND_LIMITS.text
  const canCopy = typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function'

  useEffect(() => {
    if (copied === null) return
    const timer = setTimeout(() => setCopied(null), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  useEffect(() => {
    if (checked) resultHeading.current?.focus() // trình đọc màn hình đọc ngay kết quả
  }, [checked])

  async function handleCheck(e: FormEvent) {
    e.preventDefault()
    if (!canCheck) return
    setError('')
    setUsedNotice('')
    setIsChecking(true)
    const lineContext = context.trim()
    try {
      const result = await checkPresend({ text: trimmed, channel, goalType, chatLang, ...(lineContext && { context: lineContext }) })
      setChecked({ text: trimmed, chatLang, result })
      setCopied(null)
      setCopyError('')
    } catch (err) {
      setError(errorMessage(err)) // ô nháp giữ nguyên để sửa hoặc thử lại
    } finally {
      setIsChecking(false)
    }
  }

  async function copy(suggestion: string, index: number | 'draft' | 'subject') {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(suggestion)
      setCopied(index)
    } catch {
      setCopyError(dict.common.copyFailed)
    }
  }

  function changeDraft(value: string) {
    setDraft(value)
    onDraftChange?.(value)
  }

  function use(suggestion: string) {
    setCopied(null)
    changeDraft(suggestion.slice(0, PRESEND_LIMITS.text))
    setUsedNotice(t.used)
    const field = draftBox.current?.querySelector('textarea')
    field?.focus()
    field?.scrollIntoView?.({ block: 'center' })
  }

  const result = checked?.result
  const reasons = result && checked ? (displayReasons({ reasonCodes: result.reasonCodes }, { uiLang, chatLang: checked.chatLang }) ?? []) : []
  const suggestions = result?.suggestions.slice(0, PRESEND_LIMITS.suggestions) ?? []

  return (
    <div className={initial ? 'flex flex-col gap-4' : 'mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 px-4 py-4'}>
      {!initial && <ScreenHeader title={t.title} backLabel={dict.common.backToPicker} onBack={onBack} action={settingsButton} />}
      <p className="text-base text-ink-muted">{initial ? t.fromPractice : t.intro}</p>

      <form onSubmit={handleCheck} className="flex flex-col gap-4">
        {initial?.subject && (
          <div className="flex items-center gap-2 rounded-card bg-surface-low px-4 py-2">
            <p className="min-w-0 flex-1 break-words text-base text-ink">
              <span className="block text-sm text-ink-muted">{t.subject}</span>
              {initial.subject}
            </p>
            {canCopy && (
              <button type="button" onClick={() => void copy(initial.subject ?? '', 'subject')} className={TEXT_BUTTON}>
                {copied === 'subject' ? dict.common.copied : t.copySubject}
              </button>
            )}
          </div>
        )}
        <div ref={draftBox}>
          <CountedField
            label={t.draft}
            value={draft}
            onChange={(value) => {
              changeDraft(value)
              setCopied(null)
              setCopyError('')
            }}
            maxLength={initial?.channel === 'email' ? EMAIL_LIMITS.body : PRESEND_LIMITS.text}
            error={trimmed.length > PRESEND_LIMITS.text ? fill(t.tooLong, { max: PRESEND_LIMITS.text }) : undefined}
            isMultiline
            placeholder={t.draftPlaceholder}
          />
        </div>
        {canCopy && trimmed && (
          <button type="button" onClick={() => void copy(draft, 'draft')} className={SECONDARY_BUTTON}>
            {copied === 'draft' ? dict.common.copied : t.copyDraft}
          </button>
        )}
        {copyError && <p role="alert" className="text-sm font-semibold text-danger">{copyError}</p>}
        <p aria-live="polite" className="sr-only">{copied !== null ? dict.common.copiedStatus : ''}</p>
        {usedNotice && (
          <p role="status" className="-mt-2 text-sm text-ink-muted">
            {usedNotice}
          </p>
        )}
        <CountedField
          label={t.context}
          value={context}
          onChange={setContext}
          maxLength={PRESEND_LIMITS.context}
          placeholder={t.contextPlaceholder}
          hint={t.contextHint}
        />
        <ChoiceGroup
          label={t.channel}
          value={channel}
          options={(['chat', 'email'] as const).map((c) => ({ value: c, label: text.channels[c].label }))}
          onChange={setChannel}
        />
        <GoalPicker value={goalType} onChange={setGoalType} />
        <ChoiceGroup
          label={t.lang}
          value={chatLang}
          options={(['vi', 'en'] as const).map((l) => ({ value: l, label: text.dossierLangs[l] }))}
          onChange={setChatLang}
        />
        <button type="submit" disabled={!canCheck} className={PRIMARY_BUTTON}>
          {isChecking ? t.checking : t.check}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
          ⚠️ {error}
        </p>
      )}

      {result?.safety && (
        <div className="-mx-4">
          <SafetyPanel
            notice={result.safety}
            onContinue={() => {
              setChecked(null)
              draftBox.current?.querySelector('textarea')?.focus()
            }}
          />
        </div>
      )}

      {result && checked && !result.safety && (
        <section aria-labelledby="presend-result" className="flex flex-col gap-4 pb-6">
          <h2
            id="presend-result"
            ref={resultHeading}
            tabIndex={-1}
            className={`flex items-center gap-2 rounded-card px-4 py-3 text-xl font-bold outline-none ${IMPACT_STYLE[result.impact].box}`}
          >
            <span aria-hidden="true">{IMPACT_STYLE[result.impact].icon}</span>
            {text.presendImpacts[result.impact]}
          </h2>
          {result.forecast && (
            <p data-content className="text-base text-ink">
              {result.forecast}
            </p>
          )}
          {result.isPartial && (
            <p role="status" className="rounded-card bg-surface-low px-4 py-3 text-sm text-ink-muted">
              {t.partial}
            </p>
          )}

          <div className="flex flex-col gap-2 rounded-card bg-card px-4 py-3 shadow-card">
            <h3 className="text-base font-bold text-ink">{t.sentences}</h3>
            <XRayText text={checked.text} highlights={result.highlights} className="text-base text-ink" />
            {result.highlights.length > 0 ? <XRayLegend /> : <p className="text-sm text-ink-muted">{t.noHighlights}</p>}
          </div>

          {reasons.length > 0 && (
            <ul aria-label={t.why} className="flex flex-wrap gap-1.5">
              {reasons.map((r, i) => (
                <li key={i} data-tone={reasonTone(r)} className={`rounded-chip px-2.5 py-0.5 text-sm font-semibold ${REASON_CHIP[reasonTone(r)]}`}>
                  {r}
                </li>
              ))}
            </ul>
          )}

          {suggestions.length > 0 && (
            <div className="flex flex-col gap-3">
              <h3 className="text-base font-bold text-ink">{t.suggestions}</h3>
              {suggestions.map((s, i) => (
                <article key={i} aria-label={fill(t.suggestion, { index: i + 1 })} className="flex flex-col gap-2 rounded-card bg-surface-low px-4 py-3">
                  <p data-content className="text-base whitespace-pre-wrap text-ink">
                    {s}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => use(s)} className={SECONDARY_BUTTON}>
                      {t.use}
                    </button>
                    {canCopy && (
                      <button type="button" onClick={() => void copy(s, i)} className={TEXT_BUTTON}>
                        {copied === i ? dict.common.copied : dict.common.copy}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
