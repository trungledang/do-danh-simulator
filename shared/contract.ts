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
  // true = bản dùng thử công khai (PUBLIC_DEMO): FE hiện lời báo riêng tư một lần trước khi dùng. Thêm 2026-12-22 (F79).
  publicDemo?: boolean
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
  // v3.0 W4 (blueprint §6.6). Dữ liệu cũ thiếu các trường này thì parseSettings điền mặc định.
  theme: 'light' | 'dark' | 'system'
  /** warm = bong bóng ấm của Dỗ Dành; zalo = gọn, xanh dương kiểu Zalo/Messenger */
  chatStyle: 'warm' | 'zalo'
  /** ngôn ngữ giao diện, tách khỏi ngôn ngữ cuộc nhắn (chatLang) */
  uiLang: 'vi' | 'en'
  /** chế độ lượt mặc định khi bắt đầu phiên tập */
  defaultMode: RehearsalMode
  /** kho riêng tư trên máy (IndexedDB) tự xoá sau bao nhiêu giờ */
  localTtlHours: 1 | 24 | 168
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
  /** Một trong ba nguồn nhân vật: kịch bản có sẵn, hồ sơ đã lưu (W2), hoặc nhân vật gửi kèm (W2: tạo nhanh, nhập ảnh) */
  scenarioId?: string
  /** Hồ sơ đã lưu của chính người này (cần đăng nhập) */
  dossierId?: string
  /** Nhân vật chưa lưu: luôn chạy kiểu không lưu (token), server không ghi gì */
  character?: DossierInput
  /** Câu mở đầu cho hồ sơ/nhân vật gửi kèm (≤ 300 ký tự); thiếu thì dùng câu mặc định theo ngôn ngữ */
  opening?: string
  /** Đoạn chat thật nhập từ ảnh hoặc dán (≤ 12 tin, mỗi tin ≤ 300 ký tự): server gộp thành bối cảnh, không tính lượt */
  seed?: ChatMessage[]
  chatLang?: ChatLang
  mode?: RehearsalMode // mặc định ranked
  goalType?: RehearsalGoal // mặc định apology
  /** W3: 'email' = soạn thư (tiêu đề + thân thư, tối đa EMAIL_LIMITS.maxTurns lượt). Mặc định chat */
  channel?: RehearsalChannel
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
  /** id kịch bản; phiên dựng từ hồ sơ là 'dossier', từ nhân vật gửi kèm là 'custom' */
  scenarioId: string
  /** W2: hồ sơ gốc nếu có */
  dossierId?: string
  /** W2: tên và avatar nhân vật để FE hiện ở đầu màn chat */
  partnerName: string
  avatar?: string
  chatLang: ChatLang
  mode: RehearsalMode
  goalType: RehearsalGoal
  /** W3: kênh tập */
  channel: RehearsalChannel
  difficulty: RehearsalDifficulty
  score: number
  emotion: Emotion
  /** ranked: kiên nhẫn còn lại; unlimited: null */
  patience: number | null
  /** W2: kiên nhẫn tối đa (ranked), để FE vẽ thanh mà không phải biết luật game; unlimited: null */
  patienceMax: number | null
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
  /** chat: ≤ GAME.MAX_MESSAGE_LENGTH; email: thân thư ≤ EMAIL_LIMITS.body */
  message: string
  /** W3, chỉ kênh email: tiêu đề thư (≤ EMAIL_LIMITS.subject). Thiếu hoặc rỗng thì bị trừ điểm nhẹ (EMAIL_NO_SUBJECT) */
  subject?: string
  /** số lượt FE đang thấy; lệch với server (tab cũ, gửi hai lần) thì 409 */
  turnIndex: number
}

export type RehearsalHintRequest = Pick<RehearsalTurnRequest, 'sessionId' | 'token' | 'memory' | 'turnIndex'>

export interface RehearsalTurnResponse extends RehearsalState {
  reply: string
  bubbles: ReplyBubble[]
  delta: number
  reasonCodes: ReasonCode[]
  safety?: SafetyNotice
  /** chỉ khi hết phiên */
  secretWish?: string
  /** W2, phiên có lưu: id hai nút vừa ghi, để FE gắn nút rẽ nhánh vào đúng tin */
  userNodeId?: string
  partnerNodeId?: string
  /** W3, kênh email: soi từng câu trong thư người chơi vừa gửi (vị trí tính trên message đã trim) */
  xray?: XRayHighlight[]
  /** W3, kênh email: tiêu đề thư trả lời của nhân vật ("Re: …") */
  replySubject?: string
}

// ───────────── v3.0 W2: hồ sơ người quen, nhập ảnh chụp, rẽ nhánh ─────────────
export type CommStyle = 'analyst' | 'accommodator' | 'assertive' | 'mixed'
/** 'mixed' = tiếng Việt hay chêm tiếng Anh kiểu Gen Z (deadline, seen, ghost) */
export type DossierLang = ChatLang | 'mixed'

export const DOSSIER_LIMITS = Object.freeze({
  name: 40,
  avatar: 8,
  gender: 20,
  roleOrJob: 60,
  listItems: 8,
  listItem: 60,
  defaultReason: 200,
  description: 600,
  secretWish: 200,
  opening: 300,
  seedMessages: 12,
  seedText: 300,
  maxAge: 120,
})

/** 9 trường của blueprint (tên, tuổi, giới tính, nghề, thích, ghét, kiểu giao tiếp, lý do, mô tả) + độ khó + điều thầm mong */
export interface DossierInput {
  name: string
  avatar?: string | null
  age?: number | null
  gender?: string | null
  roleOrJob?: string | null
  likes: string[]
  dislikes: string[]
  commStyle: CommStyle
  defaultReason?: string | null
  description?: string | null
  reasonDifficulty: RehearsalDifficulty
  /** null khi trả về hồ sơ đang ẩn điều thầm mong (xem hasSecretWish) */
  secretWish?: string | null
  hideSecretWish: boolean
  chatLang: DossierLang
}

export interface Dossier extends DossierInput {
  id: string
  /** true khi có điều thầm mong, kể cả lúc đang ẩn */
  hasSecretWish: boolean
  createdAt: number
  updatedAt: number
}

// GET /api/dossiers
export interface DossierListResponse {
  dossiers: Dossier[]
}
// POST /api/dossiers, PUT /api/dossiers/:id
export interface DossierResponse {
  dossier: Dossier
}

// POST /api/dossiers/draft: tạo nhanh từ một dòng mô tả (khách cũng dùng được, tốn 1 lượt AI)
export interface DossierDraftRequest {
  text: string // 5..300 ký tự, vd "mẹ mình, 50 tuổi, giận vì mình về muộn"
  chatLang?: ChatLang
}
export interface DossierDraftResponse {
  draft: DossierInput
  opening: string
}

// POST /api/import/screenshot (ảnh base64, ≤ 5MB) và POST /api/import/text (dán đoạn chat)
export type ImportSpeaker = 'partner' | 'user'
export interface ImportScreenshotRequest {
  /** data base64 không kèm tiền tố "data:"; chỉ PNG, JPEG, WebP */
  imageBase64: string
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
  chatLang?: ChatLang
}
export interface ImportTextRequest {
  text: string // 10..4000 ký tự
  chatLang?: ChatLang
}
export interface ImportedMessage {
  speaker: ImportSpeaker
  text: string
}
export interface ImportResponse {
  /** "AI hiểu: [tên] đang [cảm xúc] vì [lý do]" cho Thẻ xác nhận */
  partnerName: string
  partnerFeeling: string
  reason: string
  /** Ẩn ý trong tin cuối của đối phương (Subtext Decoder) */
  subtext: string
  /** Đoạn chat đọc được, cũ trước mới sau; FE cho đổi vai trước khi tập */
  messages: ImportedMessage[]
  draft: DossierInput
  chatLang: DossierLang
  /** nguồn đọc: 'vision' (ảnh), 'text' (dán), 'mock' (chế độ thử) */
  source: 'vision' | 'text' | 'mock'
}
/** 503 khi mọi model đọc ảnh đều lỗi: FE mở ô dán chữ */
export interface ImportUnavailableError extends ApiError {
  fallback: 'paste'
}

// GET /api/rehearsal/sessions/:id và POST /api/rehearsal/sessions/:id/fork (chỉ phiên có lưu)
export interface RehearsalNode {
  id: string
  parentId: string | null
  role: 'user' | 'partner'
  turnIndex: number
  text: string
  bubbles?: ReplyBubble[]
  delta: number
  score: number
  patience: number | null
  reasonCodes: ReasonCode[]
  /** W3, kênh email: tiêu đề thư của nút này */
  subject?: string
  /** W3, kênh email, nút của người chơi: soi từng câu */
  xray?: XRayHighlight[]
}
export interface RehearsalTreeResponse {
  state: RehearsalState
  /** mọi nút của mọi nhánh, theo thứ tự tạo */
  nodes: RehearsalNode[]
  activeNodeId: string
}
/** nodeId là một tin của NGƯỜI CHƠI: nhánh đang chọn lùi về ngay trước tin đó để gõ câu khác */
export interface RehearsalForkRequest {
  nodeId: string
}


// ───────────── v3.0 W3: kênh email, soi từng câu (X-Ray), kiểm tra trước khi gửi ─────────────
export type RehearsalChannel = 'chat' | 'email'

export const EMAIL_LIMITS = Object.freeze({
  subject: 120,
  body: 3000,
  /** thư trả lời của nhân vật */
  replyBody: 900,
  /** blueprint: email chấm trong 1–3 hồi âm */
  maxTurns: 3,
})

/** red = phòng thủ/đổ lỗi/khinh miệt · yellow = câu rỗng, văn mẫu · green = câu mở khoá (nhận lỗi, thấu hiểu, bù đắp, ranh giới rõ) */
export type XRayTone = 'red' | 'yellow' | 'green'
export type XRayKind =
  | 'blame'
  | 'defensive'
  | 'contempt'
  | 'minimize'
  | 'empty'
  | 'template'
  | 'responsibility'
  | 'empathy'
  | 'repair'
  | 'boundary'
  | 'question'

export interface XRayHighlight {
  /** vị trí (code unit, như String.slice) trong văn bản đã trim; end không tính */
  start: number
  end: number
  /** đoạn văn thứ mấy (0 = đoạn đầu), đoạn cách nhau bằng dòng trống */
  paragraph: number
  tone: XRayTone
  kind: XRayKind
  /** gợi ý sửa câu này, giữ giọng người viết (≤ 200 ký tự); câu xanh thường không có */
  fix?: string
  /** 'code' = luật tất định bắt được, 'ai' = AI chỉ ra và code đã kiểm câu trích có thật */
  source: 'code' | 'ai'
}

export const PRESEND_LIMITS = Object.freeze({ text: 1500, context: 300, minText: 2, fix: 200, suggestions: 2 })

// POST /api/presend: dán tin nháp sắp gửi ngoài đời → dự báo tác động + tối đa 2 câu sửa nhẹ giữ giọng (khách dùng được, tốn 1 lượt AI)
export interface PreSendRequest {
  text: string
  /** gửi cho ai, chuyện gì (≤ 300 ký tự), giúp dự báo sát hơn */
  context?: string
  channel?: RehearsalChannel // mặc định chat
  goalType?: RehearsalGoal // mặc định apology
  chatLang?: ChatLang // mặc định vi
}

/** good = nên gửi · mixed = gửi được nhưng nên sửa · risky = dễ làm chuyện tệ hơn */
export type PreSendImpact = 'good' | 'mixed' | 'risky'

export interface PreSendResponse {
  impact: PreSendImpact
  /** người nhận nhiều khả năng cảm thấy gì (1–2 câu) */
  forecast: string
  reasonCodes: ReasonCode[]
  highlights: XRayHighlight[]
  /** 0–2 bản sửa nhẹ, cùng giọng, cùng độ dài tương đối */
  suggestions: string[]
  /** true khi AI lỗi: chỉ có phần code tự soi được, không trừ lượt */
  isPartial: boolean
  /** có dấu hiệu khủng hoảng: dừng, không phân tích, hiện hỗ trợ */
  safety?: SafetyNotice
}

// ───────────── v3.0 W4: phòng phân tích tâm lý (Autopsy), thẻ chiêu, sổ tay ─────────────
/** Cơ sở giải thích: Lewicki (xin lỗi 6 phần), Gottman (4 kỵ sĩ, ngập cảm xúc), Chris Voss (gọi tên cảm xúc, câu hỏi mở),
 *  IRP (Rehearsal CHI'24), NVC (quan sát, cảm xúc, nhu cầu, đề nghị), face_vi (thể diện, xưng hô Việt) */
export type PsychPrinciple = 'lewicki' | 'gottman' | 'voss' | 'irp' | 'nvc' | 'face_vi'

export const AUTOPSY_LIMITS = Object.freeze({ turns: 30, text: 3000, why: 280, rewrite: 300, keyLesson: 280 })

/** Một tin của người chơi kèm kết quả lượt đó (FE đang giữ); dùng khi phiên không lưu */
export interface AutopsyTurnInput {
  text: string
  reasonCodes?: ReasonCode[]
  delta?: number
}

// POST /api/rehearsal/autopsy: phân tích từng tin của người chơi sau trận (tốn 1 lượt AI)
export interface AutopsyRequest {
  /** phiên có lưu của chính người này: server tự đọc nhánh đang chọn (goalType, chatLang, channel, partnerName lấy theo phiên).
   *  Gửi đúng MỘT trong sessionId và turns: cả hai hoặc không có cái nào là 400 */
  sessionId?: string
  /** phiên không lưu: 1..AUTOPSY_LIMITS.turns tin của người chơi, cũ trước mới sau */
  turns?: AutopsyTurnInput[]
  partnerName?: string
  goalType?: RehearsalGoal
  chatLang?: ChatLang
  channel?: RehearsalChannel
}

/** good = nên giữ cách nói này · mixed = được một phần · bad = làm chuyện tệ hơn */
export type AutopsyVerdict = 'good' | 'mixed' | 'bad'

export interface AutopsyTurn {
  /** thứ tự tin của người chơi, 0 = tin đầu */
  index: number
  text: string
  /** do code tính từ delta khi có; không có delta thì theo AI */
  verdict: AutopsyVerdict
  principle: PsychPrinciple
  /** vì sao, theo cơ chế tâm lý (≤ AUTOPSY_LIMITS.why) */
  why: string
  /** câu viết lại giữ giọng người chơi; không có khi câu đã tốt hoặc AI lỗi */
  rewrite?: string
  reasonCodes: ReasonCode[]
}

export interface AutopsyResponse {
  turns: AutopsyTurn[]
  /** bài học chính của cả trận (1 câu) */
  keyLesson: string
  /** true khi AI lỗi: chỉ có phần code tính được (đánh giá, nguyên lý theo mã lý do), không trừ lượt */
  isPartial: boolean
  /** Có tin mang dấu hiệu khủng hoảng (code bắt): không gọi AI, không trừ lượt, isPartial true, FE hiện bảng hỗ trợ.
   *  Thêm 2026-12-18 (W4, F61) */
  safety?: SafetyNotice
}

// Thẻ chiêu 30 giây: nội dung tĩnh ở shared/playbook.ts (VI/EN), không gọi server
export interface PlaybookCardText {
  title: string
  /** câu sai (đỏ) */
  bad: string
  /** câu đỉnh (xanh) */
  good: string
  /** cơ chế tâm lý, 1–2 câu */
  mechanism: string
}
export interface PlaybookCard {
  id: string
  principle: PsychPrinciple
  goalType: RehearsalGoal
  /** kịch bản có sẵn để bấm "Thử áp dụng" */
  scenarioId: string
  vi: PlaybookCardText
  en: PlaybookCardText
}

// Sổ tay cá nhân (bảng user_notes, chỉ người đã đăng nhập)
export type NoteKind = 'phrase' | 'insight' | 'playbook_pin'
export const NOTE_LIMITS = Object.freeze({ title: 80, content: 600, tags: 5, tag: 24, max: 200 })

export interface NoteInput {
  kind: NoteKind
  title: string
  content: string
  /** ghi chú cho một người quen (hồ sơ của chính người này) */
  dossierId?: string | null
  tags: string[]
}
export interface Note extends NoteInput {
  id: string
  createdAt: number
  updatedAt: number
}
// GET /api/notes (?dossierId=) → NoteListResponse; POST /api/notes, PUT /api/notes/:id → NoteResponse; DELETE → 204
export interface NoteListResponse {
  notes: Note[]
}
export interface NoteResponse {
  note: Note
}
