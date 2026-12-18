import { useId } from 'react'

interface Props<T> {
  compact?: boolean
  label: string
  /** một dòng giải thích dưới tên nhóm */
  hint?: string
  value: T
  /** `lang`: nhãn viết bằng ngôn ngữ khác giao diện (tên ngôn ngữ trong nút chọn ngôn ngữ, F67) */
  options: { value: T; label: string; lang?: string }[]
  onChange: (value: T) => void
}

/** Chọn một trong vài giá trị. Radio thật: có sẵn phím mũi tên và trình đọc màn hình. */
export default function ChoiceGroup<T extends string | number | null>({ compact, label, hint, value, options, onChange }: Props<T>) {
  const name = useId()
  const hintId = useId()
  return (
    <fieldset className="min-w-0" aria-describedby={hint ? hintId : undefined}>
      <legend className={compact ? "sr-only" : "mb-2 text-base font-semibold text-ink"}>{label}</legend>
      {hint && (
        <p id={hintId} className={compact ? "sr-only" : "-mt-1 mb-2 text-sm text-ink-muted"}>
          {hint}
        </p>
      )}
      <div className={compact ? "flex gap-1 rounded-input bg-surface-high p-1" : "flex flex-wrap gap-1 rounded-input bg-surface-low p-1"}>
        {options.map((option) => (
          <label key={option.label} className="min-w-0 flex-auto cursor-pointer">
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span lang={option.lang} className={`${compact ? "px-1" : "px-3"} grid min-h-11 place-items-center rounded-input text-center wrap-anywhere text-sm font-semibold text-ink-muted transition-colors hover:bg-primary-soft peer-checked:bg-primary peer-checked:text-on-primary peer-checked:hover:bg-primary-hover peer-checked:hover:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary`}>
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
