// Hợp đồng dữ liệu FE <-> BE. CHỈ sửa khi cả 2 người đồng ý (xem docs/api-contract.md).

export type Emotion = 'furious' | 'angry' | 'sulky' | 'softening' | 'happy'

export type GameStatus = 'playing' | 'won' | 'lost'

export type Difficulty = 'easy' | 'medium' | 'hard'

export interface Scenario {
  id: string
  title: string // "Người yêu giận vì quên kỷ niệm"
  emoji: string
  partnerName: string // tên nhân vật đang giận
  persona: string // mô tả tính cách, dùng trong system prompt
  situation: string // bối cảnh hiển thị cho người chơi
  opening: string // câu mở đầu của nhân vật
  difficulty?: Difficulty // thêm 2026-12-10; không có = 'medium'. Điểm khởi đầu: startScoreFor() trong shared/game.ts
}

export interface ChatMessage {
  role: 'user' | 'partner'
  text: string
}

// POST /api/turn
export interface TurnRequest {
  scenarioId: string
  history: ChatMessage[] // các lượt TRƯỚC tin nhắn hiện tại
  message: string // tin nhắn người chơi vừa gửi (1..500 ký tự)
  score: number // điểm tha thứ hiện tại 0..100
  difficulty?: Difficulty // người chơi tự chọn; không gửi = độ khó mặc định của nhân vật
}

// Thứ AI phải trả về (JSON thuần)
export interface AiTurn {
  reply: string
  delta: number // số nguyên -30..+30
  emotion: Emotion
}

export interface TurnResponse extends AiTurn {
  score: number // điểm sau khi cộng delta (đã kẹp 0..100)
  status: GameStatus
  // Vì sao được/mất điểm, vd ["✓ Nhận lỗi cụ thể", "✗ Viện cớ, đổ lỗi"]. Thêm 2026-12-10 (không phá FE cũ).
  reasons?: string[]
  // Chỉ có khi status != 'playing': tiết lộ "điều thầm mong" ở màn kết quả. Thêm 2026-12-10.
  secretWish?: string
}

export interface ApiError {
  error: string
}

export const GAME = {
  START_SCORE: 30, // 20 thì một câu tệ ở lượt 1 là thua ngay (đã chơi thử)
  WIN_SCORE: 100,
  LOSE_SCORE: 0,
  MAX_TURNS: 10,
  MAX_DELTA: 30,
  MAX_MESSAGE_LENGTH: 500,
} as const

// POST /api/hint — "Quân sư" AI: chatbot hỗ trợ người chơi, gợi ý câu dỗ tiếp theo
export interface HintRequest {
  scenarioId: string
  history: ChatMessage[]
  score: number
}

export interface HintResponse {
  suggestion: string // câu người chơi có thể gửi
  why: string // 1 câu giải thích vì sao câu đó hiệu quả
}
