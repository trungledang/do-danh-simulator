import type { ChatLang, CommStyle, GameSettings, DossierLang, PreSendImpact, RehearsalChannel, RehearsalDifficulty, RehearsalMode, RehearsalStatus, XRayKind, XRayTone } from '../../shared/contract'
import type { ReasonCode } from '../../shared/reasonCodes'
import type { accountVi } from './account.vi'
import type { commonVi } from './common.vi'
import type { gameVi } from './game.vi'
import type { LabDictionary } from './labTypes'
import type { practiceUiVi } from './practiceUi.vi'
import type { rehearsalVi } from './rehearsal.vi'
import type { Strings } from './strings'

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
    /** W3: kênh tập (tin nhắn hay email) */
    channels: Record<RehearsalChannel, { label: string; hint: string }>
    /** W3, kênh email: "Còn 2/3 bức thư" ({left}, {max}) */
    letters: string
    /** W3, kênh email chế độ Tự do: {turns} là số thư đã gửi */
    unlimitedLetters: string
    /** W3, X-Ray: tên màu (không chỉ dựa vào màu) và nhãn từng loại câu */
    xrayTones: Record<XRayTone, string>
    xrayKinds: Record<XRayKind, string>
    /** W3, kiểm tra trước khi gửi: nhãn dự báo tác động */
    presendImpacts: Record<PreSendImpact, string>
  }
  /** W4: chữ của màn chat (ván chat và phòng tập) */
  chat: {
    /** khung nhập bị khoá khi nhân vật block người chơi (kiểu diegetic, như app nhắn tin thật) */
    blocked: string
    /** nút bỏ qua đoạn dừng ở khung bị khoá để xem màn kết quả ngay */
    seeResult: string
  }
  /** W4: các cài đặt mới (blueprint §6.6). Nhãn chế độ lượt dùng lại practice.modes. */
  settings: {
    theme: { label: string; options: Record<GameSettings['theme'], string> }
    chatStyle: { label: string; options: Record<GameSettings['chatStyle'], string> }
    /** F67: tên mỗi ngôn ngữ trong nút chọn là tên tự gọi (UI_LANG_NAMES), không nằm trong từ điển */
    uiLang: { label: string; hint: string }
    practiceGroup: string
    defaultMode: string
    localTtl: { label: string; hint: string; options: Record<GameSettings['localTtlHours'], string> }
    /** F67: phần còn lại của bảng cài đặt (v2) */
    title: string
    close: string
    soundGroup: string
    sound: string
    volume: string
    vibration: string
    displayGroup: string
    motion: { label: string; options: Record<GameSettings['motion'], string> }
    textSize: { label: string; options: Record<GameSettings['textSize'], string> }
    gameplayGroup: string
    difficulty: string
    replyPace: { label: string; options: Record<GameSettings['replyPace'], string> }
    replayTutorial: string
    replayTutorialNext: string
    reset: string
    savedOnDevice: string
    saveFailed: string
    savedToAccount: string
  }
  /** W4 (F65): kho riêng tư trên máy (IndexedDB) */
  privacy: {
    /** hàng ở "Tập với người thật" và tiêu đề tấm lịch sử */
    historyTitle: string
    /** "{count} phiên · tự xoá sau {ttl}" */
    historyHint: string
    /** dòng nói thật: chỉ đọc lại, không tập tiếp được; {ttl} là hạn giữ */
    historyNote: string
    historyLoading: string
    historyEmpty: string
    historyError: string
    historyBack: string
    /** "{turns} lượt" */
    historyTurns: string
    historyStatuses: Record<RehearsalStatus, string>
    transcriptLabel: string
    /** Panic Clear: nút trên đầu Cài đặt (chữ ngắn) và tên đầy đủ cho trình đọc màn hình */
    panicButton: string
    panicLabel: string
    panicTitle: string
    panicDescription: string
    panicConfirm: string
    panicCancel: string
    panicDone: string
    panicFailed: string
  }
  /** v3.0 W4 (F66): phòng phân tích tâm lý, thẻ chiêu, sổ tay (src/i18n/labTypes.ts) */
  lab: LabDictionary
  /**
   * F67 (W4): chữ còn lại của giao diện (nút, menu, nhãn, lỗi phía máy), chia theo khu vực. Kiểu lấy từ bản
   * tiếng Việt (bản gốc) qua Strings<>, nên bản tiếng Anh thiếu hay thừa khoá thì tsc báo.
   */
  common: Strings<typeof commonVi>
  game: Strings<typeof gameVi>
  rehearsal: Strings<typeof rehearsalVi>
  practiceUi: Strings<typeof practiceUiVi>
  account: Strings<typeof accountVi>
}
