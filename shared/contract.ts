// Hợp đồng dữ liệu FE <-> BE. CHỈ sửa khi cả 2 người đồng ý (xem docs/api-contract.md).
import type { ReplyBubble } from './bubbles'
import type { ReasonCode } from './reasonCodes'
import type { SafetyNotice } from './safety'

export type { ReasonCode } from './reasonCodes'
export type { BubbleReaction, ReplyBubble } from './bubbles'
export type { CrisisKind, SafetyNotice } from './safety'

export type Emotion = 'furious' | 'angry' | 'sulky' | 'softening' | 'happy'

export type GameStatus = 'playing' | 'won' | 'lost'

export type Difficulty = 'easy' | 'medium' | 'hard'

/** Ngôn ngữ của cuộc nhắn (v3.0 W0, F40). Tách khỏi ngôn ngữ giao diện: người dùng giao diện tiếng Việt vẫn tập nhắn tiếng Anh được. */
export type ChatLang = 'vi' | 'en'

export interface Scenario {
  id: string
  title: string // "Người yêu giận vì quên kỷ niệm"
  emoji: string
  partnerName: string // tên nhân vật đang giận
  persona: string // mô tả tính cách, dùng trong system prompt
  situation: string // bối cảnh hiển thị cho người chơi
  opening: string // câu mở đầu của nhân vật
  difficulty?: Difficulty // thêm 2026-12-10; không có = 'medium'. Điểm khởi đầu: startScoreFor() trong shared/game.ts
  chatLang?: ChatLang // thêm v3.0; không có = 'vi'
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
  chatLang?: ChatLang // v3.0: không gửi = 'vi'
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
  // Cùng nội dung với reasons nhưng là mã bất biến, FE đổi ra chữ theo ngôn ngữ (src/i18n). Thêm 2026-12-18 (v3.0 W0).
  reasonCodes?: ReasonCode[]
  // Chỉ có khi status != 'playing': tiết lộ "điều thầm mong" ở màn kết quả. Thêm 2026-12-10.
  secretWish?: string
  // Chỉ có khi hết ván có lưu: huy hiệu vừa đạt. Thêm 2026-12-12 (v2).
  newBadges?: BadgeId[]
  // Lời nhân vật tách 1–4 tin, mỗi tin kèm độ trễ gõ. reply = các tin nối bằng xuống dòng (FE cũ vẫn chạy).
  // Thêm 2026-12-18 (v3.0 W1).
  bubbles?: ReplyBubble[]
  // Chỉ có khi người chơi nói tới khủng hoảng thật (tự hại, bị bạo hành): dừng nhập vai, lượt KHÔNG bị tính,
  // điểm giữ nguyên, delta 0, reasonCodes ['SAFETY_CRISIS'], bubbles rỗng. Thêm 2026-12-18 (v3.0 W1).
  safety?: SafetyNotice
}

export interface ApiError {
  error: string
  // Ô nhập bị sai, để FE hiện lỗi đúng chỗ. Thêm 2026-12-12 (v2).
  field?: 'email' | 'password' | 'currentPassword' | 'displayName' | 'avatar' | 'code'
  // Phải chờ bao lâu mới thử lại được (429). Thêm 2026-12-12 (v2).
  retryAfterSeconds?: number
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
  chatLang?: ChatLang // v3.0: không gửi = 'vi'
}

export interface HintResponse {
  suggestion: string // câu người chơi có thể gửi
  why: string // 1 câu giải thích vì sao câu đó hiệu quả
}

// ───────────────── v2: tài khoản (PRD §8, thêm 2026-12-12). Chỉ thêm, không đổi API v1. ─────────────────

export const ACCOUNT = {
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 72,
  NAME_MAX: 20,
  EMAIL_MAX: 254,
  CODE_LENGTH: 6,
  CODE_TTL_MS: 10 * 60_000,
  CODE_MAX_ATTEMPTS: 5,
  RESEND_AFTER_MS: 60_000,
  SESSION_TTL_MS: 30 * 24 * 60 * 60_000,
} as const

// Avatar là emoji có sẵn, không cho tải ảnh lên.
export const AVATARS = ['🍜', '😊', '🥺', '🧋', '🐱', '🐶', '🦊', '🐼', '🍓', '🌸', '🔥', '💖'] as const
export type Avatar = (typeof AVATARS)[number]

// Người chơi đang đăng nhập, chỉ trả cho chính người đó (có email).
export interface Me {
  displayName: string
  avatar: Avatar
  email: string
  // Đã nối với Google: được xác nhận việc quan trọng bằng nút Google thay mật khẩu. Thêm 2026-12-13.
  hasGoogle: boolean
}

// GET /api/me
export interface MeResponse {
  user: Me | null // null = khách
  accountsEnabled: boolean // false = server tắt phần tài khoản, FE ẩn nút đăng nhập
  // Mã công khai để hiện nút Google. Không có = chưa cấu hình, FE ẩn nút. Thêm 2026-12-13.
  googleClientId?: string
}

// POST /api/auth/register, /resend, /forgot: đã gửi mã. Nội dung giống nhau dù email có tài khoản hay chưa.
export interface RegisterRequest {
  email: string
  password: string
  displayName: string
  avatar: Avatar
}

export interface CodeSentResponse {
  pendingId: string // gửi kèm khi nhập mã
  email: string
  resendAfterSeconds: number
}

// POST /api/auth/verify
export interface VerifyRequest {
  pendingId: string
  code: string
}

// POST /api/auth/login
export interface LoginRequest {
  email: string
  password: string
}

export type LoginResponse =
  | { status: 'ok'; user: Me }
  | { status: 'verify'; pending: CodeSentResponse } // đúng mật khẩu nhưng chưa xác nhận email

// POST /api/auth/reset
export interface ResetPasswordRequest {
  pendingId: string
  code: string
  password: string
}

// POST /api/auth/google. credential là ID token Google trả cho trình duyệt.
export interface GoogleLoginRequest {
  credential: string
}

// PATCH /api/me
export interface UpdateProfileRequest {
  displayName: string
  avatar: Avatar
}

// Xác nhận lại danh tính trước việc quan trọng: một trong hai. googleCredential phải là của đúng Google đã nối.
export interface IdentityProof {
  currentPassword?: string
  googleCredential?: string
}

// POST /api/me/password
export interface ChangePasswordRequest extends IdentityProof {
  password: string
}

// DELETE /api/me
export type DeleteAccountRequest = IdentityProof

// GET, PUT /api/me/settings. Khách lưu cùng cấu trúc này trong localStorage.
export interface GameSettings {
  isSoundOn: boolean
  volume: number // 0..100
  isVibrationOn: boolean
  motion: 'system' | 'reduced'
  textSize: 'normal' | 'large'
  difficulty: Difficulty | null // null = theo nhân vật
  replyPace: 'natural' | 'fast'
}

export interface SettingsResponse {
  settings: GameSettings | null // null = tài khoản chưa lưu cài đặt lần nào
}

// ───────────────── v2: ván do server giữ (người đã đăng nhập) ─────────────────

// Khách vẫn gửi TurnRequest / HintRequest như cũ. Có gameId thì server bỏ qua score và history.
export interface GameTurnRequest {
  gameId: string
  message: string
}

export interface GameHintRequest {
  gameId: string
}

// POST /api/games. Đang có ván dở mà không gửi replaceCurrent thì trả 409.
export interface StartGameRequest {
  scenarioId: string
  difficulty?: Difficulty
  replaceCurrent?: boolean
}

export interface SavedMessage extends ChatMessage {
  reasons?: string[] // chỉ có ở tin của nhân vật
  reasonCodes?: ReasonCode[] // như reasons, dạng mã. Ván lưu trước v3.0 không có. Thêm 2026-12-18 (v3.0 W0)
}

export interface SavedGame {
  gameId: string
  scenarioId: string
  difficulty: Difficulty
  score: number
  turnsUsed: number
  history: SavedMessage[] // gồm cả câu mở đầu
}

export interface StartGameResponse {
  game: SavedGame
}

// GET /api/games/current
export interface CurrentGameResponse {
  game: SavedGame | null
}

export interface FinishedGame {
  scenarioId: string
  difficulty: Difficulty
  status: 'won' | 'lost'
  score: number
  turnsUsed: number
  hintsUsed: number
  hasGuessedWish: boolean
  endedAt: number // mốc thời gian, mili giây
}

export interface CharacterProgress {
  scenarioId: string
  played: number
  won: number
  fastestWinTurns: number | null
}

export interface PlayerStats {
  played: number
  won: number
  currentStreak: number
  bestStreak: number
  fastestWinTurns: number | null // null = chưa thắng ván nào
  characters: CharacterProgress[]
}

// Tên, emoji và cách đạt: BADGES trong shared/stats.ts
export type BadgeId = 'firstWin' | 'fastWin' | 'mindReader' | 'soloWin' | 'wonEveryone' | 'blockedExpert'

// GET /api/me/stats
export interface StatsResponse {
  stats: PlayerStats
  badges: BadgeId[] // đã đạt
  recentGames: FinishedGame[] // 20 ván gần nhất, mới nhất trước
}

// ───────────── v3.0 W1 (F46): phiên tập /api/rehearsal ─────────────
// ranked = Thử thách (có kiên nhẫn, hết kiên nhẫn là thua); unlimited = Tự do (không giới hạn lượt, có trí nhớ cuộn).
export type RehearsalMode = 'ranked' | 'unlimited'
export type RehearsalGoal = 'apology' | 'difficult_talk'
export type RehearsalDifficulty = Difficulty | 'boss'
export type RehearsalStatus = GameStatus | 'halted_safety'

export interface RehearsalStartRequest {
  scenarioId: string
  chatLang?: ChatLang
  mode?: RehearsalMode // mặc định ranked
  goalType?: RehearsalGoal // mặc định apology
  difficulty?: RehearsalDifficulty // mặc định theo nhân vật
  /** Đã đăng nhập mà vẫn không muốn lưu: server không ghi gì vào DB (giống khách) */
  isEphemeral?: boolean
}

export interface RehearsalState {
  /** Phiên có lưu (đã đăng nhập, không ephemeral) */
  sessionId?: string
  /** Phiên không lưu: FE cầm token và gửi lại nguyên văn */
  token?: string
  /** Phiên không lưu: các tin gần nhất FE phải gửi lại nguyên văn ở lượt sau (khớp hash trong token) */
  memory?: ChatMessage[]
  scenarioId: string
  chatLang: ChatLang
  mode: RehearsalMode
  goalType: RehearsalGoal
  difficulty: RehearsalDifficulty
  score: number
  emotion: Emotion
  /** ranked: kiên nhẫn còn lại; unlimited: null */
  patience: number | null
  /** số lượt đã chơi */
  turnIndex: number
  status: RehearsalStatus
  isEphemeral: boolean
  /** chỉ có lúc bắt đầu: câu mở đầu của nhân vật */
  opening?: string
}

export interface RehearsalTurnRequest {
  sessionId?: string
  token?: string
  memory?: ChatMessage[]
  message: string
  /** số lượt FE đang thấy; lệch với server (tab cũ, gửi hai lần) thì 409 */
  turnIndex: number
}

export interface RehearsalTurnResponse extends RehearsalState {
  reply: string
  bubbles: ReplyBubble[]
  delta: number
  reasonCodes: ReasonCode[]
  safety?: SafetyNotice
  /** chỉ khi hết phiên */
  secretWish?: string
}

