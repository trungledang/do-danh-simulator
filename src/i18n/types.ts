import type { ChatLang, CommStyle, DossierLang, RehearsalDifficulty, RehearsalMode } from '../../shared/contract'
import type { ReasonCode } from '../../shared/reasonCodes'

// Từ điển giao diện (v3.0 W0, blueprint §5 tầng 1). Mỗi ngôn ngữ là một object `satisfies Dictionary`,
// thiếu khoá nào TypeScript báo lỗi ngay khi build.
export type UiLang = 'vi' | 'en'

// Nhãn lý do mở đầu bằng ký hiệu (✓ cộng, ~ trung tính, ✗ trừ, 💡 điều thầm mong, 🆘 an toàn),
// cùng quy ước với docs/api-contract.md để chip tô màu đúng ở mọi ngôn ngữ.
export interface Dictionary {
  reasons: Record<ReasonCode, string>
  /**
   * Nhãn "respect" khi cuộc nhắn là ngôn ngữ khác: tiếng Việt chấm xưng hô và vai vế,
   * tiếng Anh chấm giọng điệu (blueprint §5 tầng 2). Ghi đè `reasons` cho đúng các mã này.
   */
  respectByChatLang: Record<ChatLang, Pick<Record<ReasonCode, string>, 'RESPECT_HIGH' | 'DISRESPECT'>>
  /** Nhãn cho các giá trị liệt kê của phòng tập (v3.0 W2): kiểu giao tiếp, ngôn ngữ, độ khó, chế độ. */
  practice: {
    commStyles: Record<CommStyle, { label: string; hint: string }>
    dossierLangs: Record<DossierLang, string>
    difficulties: Record<RehearsalDifficulty, string>
    modes: Record<RehearsalMode, { label: string; hint: string }>
    /** "Kiên nhẫn 7/12": {left} và {max} được thay bằng số */
    patience: string
    /** chế độ Tự do: {turns} là số lượt đã chơi */
    unlimitedTurns: string
  }
}
