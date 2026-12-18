import { useId, useState, type KeyboardEvent } from 'react'
import { DOSSIER_LIMITS } from '../../../shared/contract'

interface Props {
  label: string
  items: string[]
  onChange: (items: string[]) => void
  placeholder?: string
}

/** Danh sách ngắn (thích, không thích) dạng chip: gõ rồi Enter hoặc bấm Thêm, ✕ để bỏ. */
export default function ListField({ label, items, onChange, placeholder }: Props) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const isFull = items.length >= DOSSIER_LIMITS.listItems
  const value = draft.trim()
  const isDuplicate = items.some((i) => i.toLowerCase() === value.toLowerCase())
  const canAdd = !isFull && value.length > 0 && !isDuplicate

  function add() {
    if (!canAdd) return
    onChange([...items, value])
    setDraft('')
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault() // không gửi cả form
    add()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-base font-semibold text-ink">
        {label}
      </label>
      {items.length > 0 && (
        <ul aria-label={label} className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li key={item} className="flex items-center rounded-chip bg-primary-soft pl-3 text-sm font-semibold text-primary">
              {item}
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i !== item))}
                aria-label={`Bỏ "${item}"`}
                className="grid size-11 place-items-center rounded-chip transition-colors hover:bg-primary-soft-hover"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={DOSSIER_LIMITS.listItem}
          disabled={isFull}
          placeholder={isFull ? `Đủ ${DOSSIER_LIMITS.listItems} mục rồi` : placeholder}
          aria-describedby={`${id}-note`}
          className="min-h-12 min-w-0 flex-1 rounded-input border-2 border-field bg-card px-4 text-base text-ink outline-none placeholder:text-ink-muted focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary-soft disabled:bg-surface-low"
        />
        <button
          type="button"
          onClick={add}
          disabled={!canAdd}
          className="min-h-12 shrink-0 rounded-input border-2 border-primary px-4 font-semibold text-primary transition-colors enabled:hover:bg-primary-soft disabled:border-track disabled:text-ink-muted"
        >
          Thêm
        </button>
      </div>
      <p id={`${id}-note`} className="text-sm text-ink-muted">
        {isDuplicate && value ? 'Đã có mục này rồi.' : `${items.length}/${DOSSIER_LIMITS.listItems} mục, mỗi mục tối đa ${DOSSIER_LIMITS.listItem} ký tự`}
      </p>
    </div>
  )
}
