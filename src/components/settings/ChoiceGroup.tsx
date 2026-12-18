import { useId } from 'react'

interface Props<T> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}

/** Chọn một trong vài giá trị. Radio thật: có sẵn phím mũi tên và trình đọc màn hình. */
export default function ChoiceGroup<T extends string | null>({ label, value, options, onChange }: Props<T>) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-2 text-base font-semibold text-ink">{label}</legend>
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
            <span className="grid min-h-11 place-items-center rounded-input px-3 text-center text-sm font-semibold text-ink-muted transition-colors hover:bg-primary-soft peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
