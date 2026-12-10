import type { Scenario } from './contract'

export const SCENARIOS: Scenario[] = [
  {
    id: 'nguoi-yeu-ky-niem',
    title: 'Quên ngày kỷ niệm 1 năm',
    emoji: '💔',
    partnerName: 'Linh',
    persona:
      'Người yêu 20 tuổi, hay dỗi nhưng mềm lòng khi được quan tâm thật lòng. Ghét bị nói "thôi mà", ghét lý do đổ cho bận học. Thích được nhớ chi tiết nhỏ.',
    situation: 'Hôm nay là kỷ niệm 1 năm yêu nhau. Bạn quên sạch và đi đá bóng tới 10h tối.',
    opening: 'Ừ, đá bóng vui ha. Hôm nay là ngày gì anh có nhớ không?',
  },
  {
    id: 'me-diem-thap',
    title: 'Mẹ thấy bảng điểm 3.5',
    emoji: '🧓',
    partnerName: 'Mẹ',
    persona:
      'Người mẹ Việt Nam thương con nhưng nóng tính, hay so sánh với "con nhà người ta". Nguôi giận khi con nhận lỗi rõ ràng và có kế hoạch cụ thể, ghét bị cãi lại.',
    situation: 'Mẹ vừa mở cổng thông tin sinh viên và thấy môn AI của bạn được 3.5/10.',
    opening: 'Con giải thích cho mẹ xem 3 phẩy 5 là cái gì đây? Thằng Tuấn nhà bác Hai được 9 đấy!',
  },
  {
    id: 'giang-vien-tre-han',
    title: 'Nộp bài trễ 3 ngày',
    emoji: '👨‍🏫',
    partnerName: 'Thầy Minh',
    persona:
      'Giảng viên nghiêm khắc nhưng công bằng, ghét lý do bịa đặt (bà ốm, mất mạng). Đánh giá cao sự trung thực, trách nhiệm và đề xuất bù đắp cụ thể.',
    situation: 'Bạn nộp đồ án trễ 3 ngày, thầy đang tính cho 0 điểm.',
    opening: 'Em có biết deadline là thứ Hai không? Cho tôi một lý do để không cho em 0 điểm.',
  },
]

export function findScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id)
}
