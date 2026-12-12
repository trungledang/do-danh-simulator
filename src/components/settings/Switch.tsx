interface Props {
  label: string
  isOn: boolean
  onChange: (isOn: boolean) => void
}

/** Công tắc bật/tắt, dựng trên checkbox thật. */
export default function Switch({ label, isOn, onChange }: Props) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-base font-semibold text-ink">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={isOn}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="flex h-8 w-14 shrink-0 items-center rounded-chip bg-field p-1 transition-colors hover:bg-ink-muted peer-checked:justify-end peer-checked:bg-primary peer-checked:hover:bg-primary-hover peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
      >
        <span className="size-6 rounded-chip bg-card" />
      </span>
    </label>
  )
}
