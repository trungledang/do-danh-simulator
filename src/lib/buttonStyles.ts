// Kiểu nút dùng chung. Rê chuột thì đổi màu nền, ấn thì lún; nút đang khoá thì không phản ứng.
const BASE = 'min-h-12 rounded-chip px-6 text-base font-bold transition-colors disabled:opacity-60'

export const PRIMARY_BUTTON = `${BASE} bg-primary text-on-primary shadow-press enabled:hover:bg-primary-hover active:translate-y-1 active:shadow-none`
export const SECONDARY_BUTTON = `${BASE} border-2 border-primary text-primary enabled:hover:bg-primary-soft`
export const DANGER_BUTTON = `${BASE} bg-danger text-on-primary shadow-press enabled:hover:bg-danger-hover active:translate-y-1 active:shadow-none`
export const TEXT_BUTTON =
  'min-h-11 rounded-chip px-4 text-base font-semibold text-primary transition-colors enabled:hover:bg-primary-soft disabled:text-ink-muted'
/** Nút tròn chỉ có ký hiệu (←, ✕, ⚙️): luôn phải kèm aria-label */
export const ICON_BUTTON =
  'grid size-11 shrink-0 place-items-center rounded-chip text-xl text-ink transition-colors enabled:hover:bg-surface-high'
