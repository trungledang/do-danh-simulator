import type { ChatLang } from '../../shared/contract'
import { isReasonCode } from '../../shared/reasonCodes'
import { reasonLabels, type UiLang } from '../i18n'

export type ReasonTone = 'good' | 'neutral' | 'bad' | 'wish'

/** Màu chip lý do theo loại (cùng màu với chip ở bong bóng chat) */
export const REASON_CHIP: Record<ReasonTone, string> = {
  good: 'bg-emotion-happy-soft text-emotion-happy',
  neutral: 'bg-surface-high text-ink-muted',
  bad: 'bg-emotion-furious-soft text-emotion-furious',
  wish: 'bg-primary-soft text-primary font-bold',
}

/** Loại chip theo ký hiệu đầu chuỗi (docs/api-contract.md): ✓ cộng, ~ trung tính, ✗ trừ, 💡 chạm điều thầm mong. */
export function reasonTone(reason: string): ReasonTone {
  const r = reason.trimStart()
  if (r.startsWith('✓')) return 'good'
  if (r.startsWith('✗')) return 'bad'
  if (r.startsWith('💡')) return 'wish'
  return 'neutral'
}

/**
 * Chữ hiển thị cho lý do của một lượt (v3.0 W0): có mã thì đổi qua từ điển theo ngôn ngữ, mã lạ
 * (server mới hơn FE) hoặc ván lưu trước v3.0 thì dùng chuỗi `reasons` server gửi như v2.
 */
export function displayReasons(
  turn: { reasons?: string[]; reasonCodes?: readonly unknown[] },
  langs: { uiLang: UiLang; chatLang: ChatLang },
): string[] | undefined {
  const codes = turn.reasonCodes
  if (!codes || !codes.every(isReasonCode)) return turn.reasons
  return reasonLabels(codes, langs)
}
