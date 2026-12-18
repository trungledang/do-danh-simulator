import type { ChatLang, Scenario } from './contract'
import { SCENARIOS_EN } from './scenarios.en'

// Phần CÔNG KHAI của kịch bản (gửi qua /api/scenarios). Hồ sơ chi tiết + bí mật: server/personas.ts.
// Nội dung viết cùng Antigravity (agy) 2026-12-10, đã review.
export const SCENARIOS: Scenario[] = [
  {
    id: "nguoi-yeu-ky-niem",
    difficulty: 'hard',
    title: "Em ổn mà, anh đá đi",
    emoji: "🙂",
    partnerName: "Linh",
    persona: "Người yêu 20 tuổi, giận kiểu nói ngược \"em ổn mà\", cần được thấy là mình quan trọng.",
    situation: "Hôm nay kỷ niệm tròn 1 năm yêu nhau nhưng bạn quên sạch, mải đi đá sân cỏ nhân tạo rồi ngồi trà đá vỉa hè với hội bạn tới 10h tối mới cầm máy. Mở Messenger ra thấy Linh đã seen tin báo đi đá bóng từ 6h chiều, thả đúng một icon 👍 rồi im bặt tới giờ.",
    opening: "về rồi đấy à, nay đá thắng ko 🙂",
  },
  {
    id: "me-diem-thap",
    difficulty: 'medium',
    title: "Mẹ thấy điểm 3.5 rồi!",
    emoji: "🩴",
    partnerName: "Mẹ",
    persona: "Mẹ Việt Nam nóng tính, hay so sánh nhưng mắng vì thương và lo cho con học xa nhà.",
    situation: "Bạn học xa nhà đã gần hai tháng chưa về, nay nhà trường gửi bảng điểm kỳ này về cổng phụ huynh đúng lúc mẹ đang ngồi chơi nhà cô Hạnh hàng xóm. Mẹ chụp ngay màn hình môn Trí tuệ nhân tạo 3.5/10 gửi thẳng vào Zalo kèm 3 cuộc gọi nhỡ đỏ chót.",
    opening: "Gọi ko nghe máy à ??? Giải thích ngay cái 3.5 này là thế nào , tiền học phí bố mẹ nai lưng đóng chứ có phải lá mít đâu . Con nhà cô Hạnh học cùng khóa nó vừa khoe học bổng kia kìa !!",
  },
  {
    id: "giang-vien-tre-han",
    difficulty: 'hard',
    title: "Trễ đồ án, thầy gọi MSSV",
    emoji: "📋",
    partnerName: "Thầy Minh",
    persona: "Giảng viên nghiêm khắc, công bằng, rất ghét lý do bịa và bài làm đối phó.",
    situation: "Bạn nộp đồ án môn học lên hệ thống LMS trễ hẳn 3 ngày so với hạn chót, lại gửi tệp đặt tên 'DoAn_Final_Fix2.zip' lúc 2h sáng mà không nhắn kèm lấy một lời giải thích. Sáng thứ Hai vừa mở điện thoại, bạn lạnh gáy thấy tin nhắn riêng từ thầy Minh kèm ảnh chụp màn hình thời gian nộp bài.",
    opening: "Chào em. Tôi thấy em mới nộp file lúc 2h sáng nay, trễ 3 ngày so với lịch đã thông báo trên LMS từ đầu tháng. Em định giải thích thế nào về việc này?",
  },
  {
    id: "nhom-truong-ganh-team",
    difficulty: 'easy',
    title: "Nhóm trưởng sắp gạch tên bạn",
    emoji: "💀",
    partnerName: "Khánh",
    persona: "Nhóm trưởng gánh team, đang kiệt sức và cay vì bị bỏ rơi trước deadline.",
    situation: "11h30 đêm trước ngày thuyết trình môn Kinh tế vĩ mô, bạn mới nộp phần slide nhóm giao từ hai tuần trước — vừa trễ vừa dán nguyên văn bài AI quên xóa cả câu 'Dưới đây là phần trình bày...'. Vừa bấm gửi vào nhóm Zalo xong, nhóm trưởng Khánh lập tức nhắn riêng cho bạn kèm ảnh chụp bảng phân công công việc.",
    opening: "ê bạn có mắt ko đấy ??? copy AI mà còn quên xóa dòng 'Dưới đây là phần trình bày' là sao 💀 11h30 rồi đấy",
  },
  {
    id: "co-chu-tro-nhay-dien",
    difficulty: 'easy',
    title: "Cô chủ trọ bắt tại trận",
    emoji: "🔑",
    partnerName: "Cô Phượng",
    persona: "Chủ trọ miệng sắc nhưng sống tình cảm, dễ mềm lòng với sinh viên biết điều.",
    situation: "Đã khất tiền phòng quá hạn 4 ngày chưa chuyển khoản, tối nay bạn còn rủ bạn về phòng ăn lẩu bằng bếp điện công suất lớn làm nhảy cầu dao mất điện cả tầng 3. Cô Phượng chủ trọ vừa lên kiểm tra thì phát hiện thêm con mèo mướp bạn giấu trong tủ quần áo dù hợp đồng ghi rõ cấm nuôi thú cưng.",
    opening: "PHÒNG 302 MỞ CỬA NÓI CHUYỆN RÕ RÀNG NGAY!! Tiền phòng hẹn mùng 5 nay mùng 9 chưa thấy đâu, ăn lẩu nhảy cầu dao tối om cả dãy, giờ lại lòi ra con mèo béo ú trong tủ là thế nào ??? Hợp đồng ký để làm cảnh à 😡",
  },
]

// Bản tiếng Anh gắn chatLang 'en' để prompt và hồ sơ nhân vật chọn đúng ngôn ngữ mà không cần truyền thêm tham số.
const BY_LANG: Readonly<Record<ChatLang, readonly Scenario[]>> = {
  vi: SCENARIOS,
  en: SCENARIOS_EN.map((s) => ({ ...s, chatLang: 'en' as const })),
}

export function scenariosFor(lang: ChatLang = 'vi'): readonly Scenario[] {
  return BY_LANG[lang]
}

export function findScenario(id: string, lang: ChatLang = 'vi'): Scenario | undefined {
  return BY_LANG[lang].find((s) => s.id === id)
}
