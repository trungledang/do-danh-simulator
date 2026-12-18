import type { FormEvent, KeyboardEvent, Ref } from 'react'
import { EMAIL_LIMITS } from '../../../shared/contract'
import { fill } from '../../i18n'
import { useDictionary } from '../../lib/uiLang'

interface Props {
  partnerName: string
  subject: string
  onSubjectChange: (value: string) => void
  body: string
  onBodyChange: (value: string) => void
  onSubmit: (e: FormEvent) => void
  canSend: boolean
  isDisabled: boolean
  isOver: boolean
  bodyRef?: Ref<HTMLTextAreaElement>
}

/** Ô soạn thư (v3.0 W3): tiêu đề + thân thư nhiều đoạn. Enter xuống dòng, Ctrl/⌘ + Enter để gửi. */
export default function EmailComposer({ partnerName, subject, onSubjectChange, body, onBodyChange, onSubmit, canSend, isDisabled, isOver, bodyRef }: Props) {
  const t = useDictionary().rehearsal.email
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && canSend) {
      e.preventDefault()
      e.currentTarget.form?.requestSubmit()
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 bg-surface px-4 pt-2 pb-4">
      <div className="flex flex-col rounded-input bg-card px-4 py-2 shadow-card focus-within:outline-2 focus-within:outline-primary">
        <div className="flex items-center gap-2 border-b border-track pb-1">
          <label htmlFor="email-subject" className="shrink-0 text-sm font-semibold text-ink-muted">
            {t.subject}
          </label>
          <input
            id="email-subject"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            maxLength={EMAIL_LIMITS.subject}
            placeholder={t.subjectPlaceholder}
            autoComplete="off"
            disabled={isDisabled}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-muted"
          />
        </div>
        <label htmlFor="email-body" className="sr-only">
          {t.body}
        </label>
        <textarea
          id="email-body"
          ref={bodyRef}
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={EMAIL_LIMITS.body}
          rows={3}
          placeholder={isOver ? t.overPlaceholder : fill(t.bodyPlaceholder, { name: partnerName })}
          disabled={isDisabled}
          className="field-sizing-content max-h-[40dvh] min-h-16 resize-none bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink-muted"
        />
        <span className="self-end text-sm text-ink-muted" aria-hidden="true">
          {body.length}/{EMAIL_LIMITS.body}
        </span>
      </div>
      <button
        type="submit"
        disabled={!canSend}
        className="min-h-11 self-end rounded-input bg-primary px-6 font-bold text-on-primary shadow-press transition-colors enabled:hover:bg-primary-hover active:translate-y-1 active:shadow-none disabled:bg-surface-high disabled:text-ink-muted disabled:shadow-none"
      >
        {t.send}
      </button>
    </form>
  )
}
