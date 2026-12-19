import { useId } from 'react'

interface Props<T> {
  label: string
  /** một dòng giải thích dưới tên nhóm */
  hint?: string
  value: T
  /** `lang`: nhãn viết bằng ngôn ngữ khác giao diện (tên ngôn ngữ trong nút chọn ngôn ngữ, F67) */
  options: { value: T; label: string; lang?: string }[]
  onChange: (value: T) => void
}

/** Chọn một trong vài giá trị. Radio thật: có sẵn phím mũi tên và trình đọc màn hình. */
export default function ChoiceGroup<T extends string | number | null>({ label, hint, value, options, onChange }: Props<T>) {
  const name = useId()
  const hintId = useId()
  return (
    <fieldset aria-describedby={hint ? hintId : undefined}>
      <legend className="mb-2 text-base font-semibold text-ink">{label}</legend>
      {hint && (
        <p id={hintId} className="-mt-1 mb-2 text-sm text-ink-muted">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-1 rounded-input bg-surface-low p-1">
        {options.map((option) => (
          <label key={option.label} className="flex-auto cursor-pointer">
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span lang={option.lang} className="grid min-h-11 place-items-center rounded-input px-3 text-center break-words text-sm font-semibold text-ink-muted transition-colors hover:bg-primary-soft peer-checked:bg-primary peer-checked:text-on-primary peer-checked:hover:bg-primary-hover peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
