import type { ReactNode } from 'react'
import { ICON_BUTTON } from '../lib/buttonStyles'

interface Props {
  title?: string
  backLabel: string
  onBack: () => void
  /** góc phải, vd nút ⚙️ (W4: Panic Clear cách màn tập tối đa 2 lần chạm) */
  action?: ReactNode
}

// Thanh trên dùng chung cho các màn v2 (.stitch/DESIGN.md): nút ← tròn, tiêu đề giữa, không đổ bóng.
export default function ScreenHeader({ title, backLabel, onBack, action }: Props) {
  return (
    <header className="grid min-h-14 grid-cols-[2.75rem_1fr_2.75rem] items-center">
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className={ICON_BUTTON}
      >
        ←
      </button>
      {title ? <h1 className="text-center text-xl font-bold text-ink">{title}</h1> : <span />}
      {action}
    </header>
  )
}
