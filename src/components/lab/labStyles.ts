import type { AutopsyVerdict } from '../../../shared/contract'

// Màu cho dòng sai/đúng và đánh giá từng câu. Luôn đi kèm ký hiệu và chữ, không chỉ dựa vào màu.
export const BAD_LINE = 'bg-emotion-furious-soft text-emotion-furious'
export const GOOD_LINE = 'bg-emotion-happy-soft text-emotion-happy'

export const VERDICT_STYLE: Record<AutopsyVerdict, string> = {
  good: GOOD_LINE,
  mixed: 'bg-caution-soft text-caution',
  bad: BAD_LINE,
}

/** Nút phụ nhỏ trong thẻ (Ghim, Chép, Lưu): vùng chạm ≥ 44px */
export const SMALL_BUTTON =
  'min-h-11 rounded-chip px-4 text-sm font-semibold text-primary transition-colors enabled:hover:bg-primary-soft disabled:text-ink-muted'
