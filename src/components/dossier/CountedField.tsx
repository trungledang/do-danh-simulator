import { useId } from 'react'

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  maxLength: number
  /** nhiều dòng (lý do, mô tả) */
  isMultiline?: boolean
  placeholder?: string
  hint?: string
  error?: string
  isRequired?: boolean
}

/** Ô nhập có nhãn ở trên và bộ đếm ký tự theo DOSSIER_LIMITS. */
export default function CountedField({ label, value, onChange, maxLength, isMultiline, placeholder, hint, error, isRequired }: Props) {
  const id = useId()
  const noteId = `${id}-note`
  const common = {
    id,
    value,
    maxLength,
    placeholder,
    required: isRequired,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': noteId,
    className: `w-full rounded-input border-2 bg-card px-4 text-base text-ink outline-none placeholder:text-ink-muted focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary-soft ${
      error ? 'border-danger' : 'border-field'
    }`,
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-base font-semibold text-ink">
        {label}
      </label>
      {isMultiline ? (
        <textarea {...common} rows={3} onChange={(e) => onChange(e.target.value)} className={`${common.className} min-h-24 py-3`} />
      ) : (
        <input {...common} onChange={(e) => onChange(e.target.value)} className={`${common.className} min-h-12`} />
      )}
      <div id={noteId} className="flex justify-between gap-3 text-sm">
        <span className={error ? 'font-semibold text-danger' : 'text-ink-muted'}>{error ? `⚠️ ${error}` : hint}</span>
        <span className="shrink-0 text-ink-muted">
          {value.length}/{maxLength}
        </span>
      </div>
    </div>
  )
}
