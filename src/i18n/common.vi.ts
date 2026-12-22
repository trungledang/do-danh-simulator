// F67: chữ dùng chung của mọi màn (nút, nhãn, lỗi phía máy). Bản gốc: kiểu Dictionary['common'] lấy từ đây.
export const commonVi = {
  back: 'Quay lại',
  backToPicker: 'Quay lại chọn kịch bản',
  close: 'Đóng',
  settings: 'Cài đặt',
  retry: 'Thử lại',
  reload: 'Tải lại',
  send: 'Gửi',
  saving: 'Đang lưu…',
  edit: 'Sửa',
  delete: 'Xoá',
  add: 'Thêm',
  undo: 'Hoàn tác',
  done: 'Xong',
  you: 'Bạn',
  /** sr-only trước tin của người chơi trong bản chép lời thoại */
  youPrefix: 'Bạn: ',
  yourMessage: 'Tin nhắn của bạn',
  conversation: 'Cuộc trò chuyện',
  reasonsLabel: 'Vì sao được/mất điểm',
  /** ô nhập tin: {name} là tên nhân vật (dữ liệu, giữ nguyên) */
  messagePlaceholder: 'Nhắn gì đó cho {name}…',
  typing: '{name} đang gõ…',
  seen: 'Đã xem',
  forgiveness: 'Điểm tha thứ',
  /** "Lượt 3/10" */
  turnOf: 'Lượt {used}/{max}',
  /** aria-valuetext của thanh điểm: "45/100, Đang giận" */
  scoreValue: '{score}/100, {emotion}',
  tagline: 'Phòng tập trước khi nhắn thật',
  playAsGuest: 'Chơi ngay, không cần tài khoản',
  login: 'Đăng nhập',
  register: 'Tạo tài khoản',
  copy: 'Chép',
  copied: 'Đã chép ✓',
  copiedStatus: 'Đã chép',
  copyFailed: 'Máy chưa cho chép tự động, bạn chọn chữ rồi chép tay nhé.',
  openingRehearsal: 'Đang mở phòng tập…',
  savedToPeople: 'Đã lưu {name} vào "Người quen của bạn".',
  saveToPeople: 'Lưu vào người quen',
  savedToPeopleShort: 'Đã lưu vào người quen',
  /** "50 tuổi" ở dòng mô tả người quen */
  age: '{age} tuổi',
  difficultyAuto: 'Theo nhân vật',
  aiBusy: 'Nhân vật đang bận suy nghĩ, thử lại nhé',
  genericError: 'Có lỗi xảy ra, thử lại nhé.',
  networkError: 'Không kết nối được máy chủ, kiểm tra mạng rồi thử lại nhé.',
  sessionExpired: 'Phiên đăng nhập đã hết hạn, đăng nhập lại để chơi tiếp.',
  /** F79: lời báo một lần trước khi dùng bản dùng thử công khai (PUBLIC_DEMO). Nói thật, không hứa quá điều code làm. */
  demo: {
    title: 'Trước khi dùng thử',
    intro: 'Đây là bản dùng thử miễn phí, chạy bằng AI gói miễn phí. Đọc nhanh mấy điều này nhé:',
    sentToAi: 'Chữ bạn gõ, đoạn chat và ảnh chụp bạn dán đều được gửi tới AI của Google (Gemini) hoặc Groq để chấm và trả lời.',
    freeTier:
      'Ở gói miễn phí, Google có thể dùng nội dung đó để cải thiện sản phẩm, và người duyệt của Google có thể đọc. Đừng gửi điều bạn không muốn người lạ đọc; che tên, số điện thoại, địa chỉ trước khi dán.',
    noAccount:
      'Bản này không có tài khoản và không lưu cuộc tập lên server. Lịch sử chỉ nằm trong trình duyệt của bạn, tự xoá theo hạn trong Cài đặt.',
    who: 'Chỉ dành cho người từ 18 tuổi, và không dùng khi đang ở EU, Anh hoặc Thuỵ Sĩ (theo điều khoản gói miễn phí của Gemini). Cả trang có giới hạn lượt AI mỗi ngày.',
    accept: 'Mình hiểu, vào dùng thử',
  },
  emotions: {
    furious: 'Đang điên',
    angry: 'Đang giận',
    sulky: 'Đang dỗi',
    softening: 'Đang mềm lòng',
    happy: 'Vui rồi',
  },
} as const
