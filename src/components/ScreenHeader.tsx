interface Props {
  title?: string
  backLabel: string
  onBack: () => void
}

// Thanh trên dùng chung cho các màn v2 (.stitch/DESIGN.md): nút ← tròn, tiêu đề giữa, không đổ bóng.
export default function ScreenHeader({ title, backLabel, onBack }: Props) {
  return (
    <header className="grid min-h-14 grid-cols-[2.75rem_1fr_2.75rem] items-center">
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="grid size-11 place-items-center rounded-chip text-xl text-ink hover:bg-surface-high"
      >
        ←
      </button>
      {title && <h1 className="text-center text-xl font-bold text-ink">{title}</h1>}
    </header>
  )
}
