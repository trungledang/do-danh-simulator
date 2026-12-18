import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type {
  Avatar,
  CommStyle,
  Difficulty,
  DossierInput,
  DossierLang,
  FinishedGame,
  GameStatus,
  NoteKind,
  RehearsalChannel,
  RehearsalDifficulty,
  RehearsalGoal,
  RehearsalMode,
  RehearsalStatus,
  SavedGame,
  SavedMessage,
} from '../shared/contract'

// Mọi truy cập DB đi qua interface này (giống Llm), để test tiêm DB trong bộ nhớ.
// Hàm đồng bộ vì node:sqlite đồng bộ: mỗi thao tác chạy trọn vẹn, không bị request khác chen ngang.
// Thời gian (ms) do nơi gọi truyền vào, để test được việc hết hạn.

export interface User {
  id: string
  email: string // đã normalizeEmail
  displayName: string
  avatar: Avatar
  passwordHash: string
  /** mã tài khoản Google đã nối, null = chưa nối */
  googleSub: string | null
  createdAt: number
}

// Một mã 6 số đã gửi qua email, kèm việc đang chờ xác nhận.
export interface PendingCode {
  id: string
  kind: 'register' | 'reset'
  email: string
  codeHash: string
  attempts: number
  sentAt: number
  expiresAt: number
  /** register: tài khoản sẽ tạo. null = email đã có tài khoản, mã này không bao giờ đúng. */
  profile: { displayName: string; avatar: Avatar; passwordHash: string } | null
  /** reset: tài khoản cần đặt lại. null = email lạ, mã này không bao giờ đúng. */
  userId: string | null
}

export interface StoredGame extends Omit<SavedGame, 'gameId'> {
  id: string
  hintsUsed: number
  hasGuessedWish: boolean
}

export interface TurnUpdate {
  /** số lượt lúc bắt đầu xử lý: lệch nghĩa là đã có request khác ghi trước */
  expectedTurnsUsed: number
  score: number
  status: GameStatus
  history: SavedMessage[]
  hasGuessedWish: boolean
}

export type Plan = 'free' | 'pro'
export type QuotaKind = 'turns' | 'vision'

export interface Entitlement {
  userId: string
  plan: Plan
  dailyTurnsUsed: number
  dailyVisionUsed: number
  quotaResetAt: number
  byokEnabled: boolean
}

export interface QuotaResult {
  isAllowed: boolean
  used: number
  resetAt: number
}

export interface Store {
  /** null nếu email đã có tài khoản */
  createUser(u: Omit<User, 'id' | 'createdAt' | 'googleSub'> & { googleSub?: string }, now: number): User | null
  findUserByEmail(email: string): User | null
  findUserById(id: string): User | null
  findUserByGoogleSub(googleSub: string): User | null
  /** false = tài khoản này đã nối với một Google khác */
  linkGoogle(userId: string, googleSub: string): boolean
  updateProfile(id: string, p: { displayName: string; avatar: Avatar }): void
  setPasswordHash(id: string, hash: string): void
  /** Xoá tài khoản và mọi dữ liệu liên quan (khoá ngoại ON DELETE CASCADE) */
  deleteUser(id: string): void

  createSession(tokenHash: string, userId: string, now: number, expiresAt: number): void
  findSessionUser(tokenHash: string, now: number): User | null
  deleteSession(tokenHash: string): void
  /** Đăng xuất mọi thiết bị, trừ phiên `exceptTokenHash` nếu có */
  deleteUserSessions(userId: string, exceptTokenHash?: string): void

  createPendingCode(p: Omit<PendingCode, 'id' | 'attempts'>): PendingCode
  findPendingCode(id: string): PendingCode | null
  findLatestRegistration(email: string): PendingCode | null
  /** Gửi lại: thay mã, đếm lại số lần thử */
  replaceCode(id: string, next: { codeHash: string; sentAt: number; expiresAt: number }): void
  /** Cộng một lần thử, trả về tổng số lần đã thử */
  countAttempt(id: string): number
  deletePendingCode(id: string): void
  deleteRegistrations(email: string): void

  /** null = người này đang có ván dở */
  createGame(userId: string, g: Omit<StoredGame, 'id' | 'turnsUsed' | 'hintsUsed' | 'hasGuessedWish'>, now: number): StoredGame | null
  /** Ván đang dở, kể cả khi không biết id. Ván quá 24 giờ bị dọn, không tính thua */
  findCurrentGame(userId: string, now: number): StoredGame | null
  abandonCurrentGame(userId: string): void
  /** Ghi một lượt. Hết ván thì xoá nội dung chat. false = ván đã đổi hoặc không còn, không ghi gì */
  saveTurn(gameId: string, turn: TurnUpdate, now: number): boolean
  countHint(gameId: string): void
  /** Cũ nhất trước */
  listFinishedGames(userId: string): FinishedGame[]

  getSettings(userId: string): unknown
  saveSettings(userId: string, settings: unknown, now: number): void

  /** v3.0: gói và hạn mức trong ngày. null = chưa có dòng nào (coi như gói free, chưa dùng gì) */
  getEntitlement(userId: string): Entitlement | null
  setPlan(userId: string, plan: Plan, byokEnabled: boolean, now: number): void
  /**
   * Trừ 1 lượt hạn mức trong MỘT câu lệnh (hai request song song không vượt hạn mức).
   * Qua mốc quotaResetAt thì đếm lại từ đầu và đặt mốc mới là nextResetAt.
   * limit null = không giới hạn. Không được trừ thì trả used hiện tại và isAllowed false.
   */
  consumeQuota(userId: string, kind: QuotaKind, limit: number | null, now: number, nextResetAt: number): QuotaResult
  /** Trả lại 1 lượt khi AI lỗi (#14 blueprint: lỗi AI không trừ lượt). Không xuống dưới 0 */
  refundQuota(userId: string, kind: QuotaKind): void

  /** v3.0 W1: tạo phiên tập kèm câu mở đầu (turn 0), active_node_id trỏ vào câu đó */
  createRehearsal(
    s: Omit<RehearsalSession, 'id' | 'status' | 'activeNodeId' | 'createdAt' | 'updatedAt' | 'channel'> & { channel?: RehearsalChannel },
    opening: NewTurnNode,
    now: number,
  ): RehearsalSession
  /** Chỉ phiên của chính người này */
  findRehearsal(id: string, userId: string): RehearsalSession | null
  /** Đường hội thoại đang chọn: từ câu mở đầu tới active_node_id (cây cho phép rẽ nhánh ở W2) */
  listActivePath(sessionId: string): TurnNode[]
  /**
   * Ghi một lượt (tin người chơi + tin nhân vật) nối vào nhánh đang chọn, trong một transaction.
   * Khoá lạc quan: chỉ ghi khi active_node_id vẫn là expectedActiveNodeId và phiên còn đang chơi. null = không ghi gì.
   * W2: trả id hai nút vừa ghi để FE gắn nút rẽ nhánh.
   */
  appendRehearsalTurn(
    sessionId: string,
    expectedActiveNodeId: string,
    user: NewTurnNode,
    partner: NewTurnNode,
    status: RehearsalStatus,
    now: number,
  ): { userNodeId: string; partnerNodeId: string } | null
  /** W2: mọi nút của mọi nhánh, theo thứ tự tạo */
  listRehearsalNodes(sessionId: string): TurnNode[]
  /**
   * W2 rẽ nhánh: đặt active_node_id về toNodeId và phiên quay lại 'playing'.
   * Khoá lạc quan như appendRehearsalTurn; toNodeId phải thuộc phiên này. false = không đổi gì.
   */
  setRehearsalActiveNode(sessionId: string, expectedActiveNodeId: string, toNodeId: string, now: number): boolean

  /** W2: hồ sơ người quen của chính người này, mới sửa trước */
  listDossiers(userId: string): StoredDossier[]
  findDossier(id: string, userId: string): StoredDossier | null
  createDossier(userId: string, input: DossierRecord, now: number): StoredDossier
  /** null = không có hồ sơ này của người này */
  updateDossier(id: string, userId: string, input: DossierRecord, now: number): StoredDossier | null
  deleteDossier(id: string, userId: string): boolean

  /** W4: sổ tay của chính người này, mới sửa trước; có dossierId thì chỉ ghi chú về người quen đó */
  listNotes(userId: string, dossierId?: string): StoredNote[]
  findNote(id: string, userId: string): StoredNote | null
  countNotes(userId: string): number
  createNote(userId: string, input: NoteRecord, now: number): StoredNote
  /** null = không có ghi chú này của người này */
  updateNote(id: string, userId: string, input: NoteRecord, now: number): StoredNote | null
  deleteNote(id: string, userId: string): boolean

  close(): void
}

// v3.0 W1 (F46): phiên tập của người đã đăng nhập. Phiên khách và phiên "không lưu" không vào DB.
export type { RehearsalChannel, RehearsalDifficulty, RehearsalGoal, RehearsalMode, RehearsalStatus } from '../shared/contract'

export interface RehearsalSession {
  id: string
  userId: string
  /** null khi phiên dựng từ hồ sơ (W2) */
  scenarioId: string | null
  /** W2: hồ sơ gốc; xoá hồ sơ thì thành null (phiên coi như không còn) */
  dossierId: string | null
  goalType: RehearsalGoal
  mode: RehearsalMode
  /** W3: 'email' = mỗi lượt là một bức thư (cột có từ migration 5, mặc định 'chat') */
  channel: RehearsalChannel
  difficulty: RehearsalDifficulty
  chatLang: 'vi' | 'en'
  status: RehearsalStatus
  activeNodeId: string | null
  createdAt: number
  updatedAt: number
}

/** Một tin trong cây hội thoại. turn_index: 0 = câu mở đầu, lượt k có tin người chơi và tin nhân vật cùng k. */
export interface TurnNode {
  id: string
  sessionId: string
  parentNodeId: string | null
  turnIndex: number
  role: 'user' | 'partner'
  /** W3 email: subject (tiêu đề thư của nút), xray (nút người chơi) */
  payload: { text: string; bubbles?: unknown[]; subject?: string; xray?: unknown[] }
  reasonCodes: string[]
  delta: number
  score: number
  patience: number | null
  secretWishClaimed: boolean
  rollingSummary: string | null
  createdAt: number
}

/** Dữ liệu ghi vào DB (đã kiểm và chuẩn hoá ở route) */
export type DossierRecord = Omit<StoredDossier, 'id' | 'userId' | 'createdAt' | 'updatedAt'>

export type NewTurnNode = Omit<TurnNode, 'id' | 'sessionId' | 'parentNodeId' | 'createdAt'>

// v3.0 W2: hồ sơ người quen. Store giữ cả điều thầm mong đang ẩn; route quyết định có trả ra hay không.
export interface StoredDossier extends Omit<DossierInput, 'secretWish'> {
  id: string
  userId: string
  secretWish: string | null
  createdAt: number
  updatedAt: number
}

// v3.0 W4: sổ tay (bảng user_notes từ migration 5). Xoá hồ sơ người quen thì ghi chú về người đó bị xoá theo
// (dossier_id ON DELETE CASCADE); xoá tài khoản thì mất hết (user_id ON DELETE CASCADE).
export interface StoredNote {
  id: string
  userId: string
  kind: NoteKind
  title: string
  content: string
  dossierId: string | null
  tags: string[]
  createdAt: number
  updatedAt: number
}

/** Dữ liệu ghi vào DB (đã kiểm và chuẩn hoá ở route) */
export type NoteRecord = Pick<StoredNote, 'kind' | 'title' | 'content' | 'dossierId' | 'tags'>

// Mỗi phần tử là một phiên bản cấu trúc. CHỈ THÊM vào cuối, không sửa cái đã phát hành,
// không xoá hay đổi tên cột: code cũ vẫn phải đọc được DB mới khi cần revert.
export const MIGRATIONS: string[] = [
  `CREATE TABLE users (
     id TEXT PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     display_name TEXT NOT NULL,
     avatar TEXT NOT NULL,
     password_hash TEXT NOT NULL,
     created_at INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX sessions_user ON sessions(user_id);
   CREATE TABLE settings (
     user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
     json TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;`,
  `CREATE TABLE pending_codes (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,
     email TEXT NOT NULL,
     code_hash TEXT NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     sent_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     profile_json TEXT,
     user_id TEXT REFERENCES users(id) ON DELETE CASCADE
   ) STRICT;
   CREATE INDEX pending_codes_email ON pending_codes(email);`,
  // Chỉ mục duy nhất: mỗi người tối đa một ván dở, kể cả khi hai máy bấm cùng lúc.
  `CREATE TABLE games (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     scenario_id TEXT NOT NULL,
     difficulty TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'playing',
     score INTEGER NOT NULL,
     turns_used INTEGER NOT NULL DEFAULT 0,
     hints_used INTEGER NOT NULL DEFAULT 0,
     has_guessed_wish INTEGER NOT NULL DEFAULT 0,
     history_json TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX games_user ON games(user_id, updated_at);
   CREATE UNIQUE INDEX games_one_playing ON games(user_id) WHERE status = 'playing';`,
  `ALTER TABLE users ADD COLUMN google_sub TEXT;
   CREATE UNIQUE INDEX users_google_sub ON users(google_sub);`,
  // v3.0 W0 (blueprint §3.1): chỉ thêm bảng mới, không đụng bảng v2. Xoá tài khoản thì mọi thứ dưới đây đi theo.
  // turn_nodes là CÂY (parent_node_id) cho 7B rẽ nhánh; turn_index đếm theo LƯỢT, không theo bong bóng.
  // Phiên is_ephemeral = 1 không bao giờ có dòng turn_nodes (privacy guard ở W4 chặn ghi).
  `CREATE TABLE dossiers (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     avatar TEXT,
     age INTEGER,
     gender TEXT,
     role_or_job TEXT,
     likes_json TEXT NOT NULL DEFAULT '[]',
     dislikes_json TEXT NOT NULL DEFAULT '[]',
     comm_style TEXT NOT NULL DEFAULT 'mixed' CHECK (comm_style IN ('analyst', 'accommodator', 'assertive', 'mixed')),
     default_reason TEXT,
     description TEXT,
     reason_difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (reason_difficulty IN ('easy', 'medium', 'hard', 'boss')),
     secret_wish TEXT,
     hide_secret_wish INTEGER NOT NULL DEFAULT 0 CHECK (hide_secret_wish IN (0, 1)),
     chat_lang TEXT NOT NULL DEFAULT 'vi' CHECK (chat_lang IN ('vi', 'en', 'mixed')),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX dossiers_user ON dossiers(user_id, updated_at);
   CREATE TABLE rehearsal_sessions (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     scenario_id TEXT,
     dossier_id TEXT REFERENCES dossiers(id) ON DELETE SET NULL,
     channel TEXT NOT NULL DEFAULT 'chat' CHECK (channel IN ('chat', 'email')),
     goal_type TEXT NOT NULL DEFAULT 'apology' CHECK (goal_type IN ('apology', 'difficult_talk')),
     mode TEXT NOT NULL DEFAULT 'ranked' CHECK (mode IN ('ranked', 'unlimited')),
     difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard', 'boss')),
     chat_lang TEXT NOT NULL DEFAULT 'vi' CHECK (chat_lang IN ('vi', 'en', 'mixed')),
     is_ephemeral INTEGER NOT NULL DEFAULT 0 CHECK (is_ephemeral IN (0, 1)),
     active_node_id TEXT,
     status TEXT NOT NULL DEFAULT 'playing' CHECK (status IN ('playing', 'won', 'lost', 'halted_safety')),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX rehearsal_sessions_user ON rehearsal_sessions(user_id, updated_at);
   CREATE TABLE turn_nodes (
     id TEXT PRIMARY KEY,
     session_id TEXT NOT NULL REFERENCES rehearsal_sessions(id) ON DELETE CASCADE,
     parent_node_id TEXT REFERENCES turn_nodes(id) ON DELETE CASCADE,
     branch_label TEXT,
     turn_index INTEGER NOT NULL CHECK (turn_index >= 0),
     role TEXT NOT NULL CHECK (role IN ('user', 'partner')),
     channel_payload_json TEXT NOT NULL,
     signals_json TEXT,
     evidence_json TEXT,
     reason_codes_json TEXT NOT NULL DEFAULT '[]',
     delta INTEGER NOT NULL DEFAULT 0,
     score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
     patience INTEGER,
     secret_wish_claimed INTEGER NOT NULL DEFAULT 0 CHECK (secret_wish_claimed IN (0, 1)),
     rolling_summary TEXT,
     created_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX turn_nodes_session ON turn_nodes(session_id, turn_index);
   CREATE INDEX turn_nodes_parent ON turn_nodes(parent_node_id);
   CREATE TABLE user_notes (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     dossier_id TEXT REFERENCES dossiers(id) ON DELETE CASCADE,
     kind TEXT NOT NULL CHECK (kind IN ('phrase', 'insight', 'playbook_pin')),
     title TEXT NOT NULL,
     content TEXT NOT NULL,
     tags_json TEXT NOT NULL DEFAULT '[]',
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX user_notes_user ON user_notes(user_id, updated_at);
   CREATE TABLE entitlements (
     user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
     plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
     daily_turns_used INTEGER NOT NULL DEFAULT 0 CHECK (daily_turns_used >= 0),
     daily_vision_used INTEGER NOT NULL DEFAULT 0 CHECK (daily_vision_used >= 0),
     quota_reset_at INTEGER NOT NULL,
     byok_enabled INTEGER NOT NULL DEFAULT 0 CHECK (byok_enabled IN (0, 1))
   ) STRICT;`,
]

// Hết hạn mã vẫn giữ thêm một ngày, để người chơi quay lại bấm "Gửi lại mã" được.
const PENDING_KEEP_MS = 24 * 60 * 60_000
const GAME_KEEP_MS = 24 * 60 * 60_000

const versionOf = (db: DatabaseSync) => Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)

export function migrate(db: DatabaseSync, path: string, migrations: string[] = MIGRATIONS): void {
  const from = versionOf(db)
  if (from >= migrations.length) return // DB mới hơn code (vừa revert): vẫn chạy vì cấu trúc chỉ thêm
  if (from > 0 && path !== ':memory:') {
    const backup = `${path}.v${from}-${Date.now()}.bak`
    db.prepare('VACUUM INTO ?').run(backup)
    console.log(`[db] đã sao lưu trước khi nâng cấp: ${backup}`)
  }
  for (let v = from; v < migrations.length; v++) {
    db.exec('BEGIN')
    try {
      db.exec(migrations[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
}

type Row = Record<string, unknown>
const toUser = (r: Row | undefined): User | null =>
  r
    ? {
        id: r.id as string,
        email: r.email as string,
        displayName: r.display_name as string,
        avatar: r.avatar as Avatar,
        passwordHash: r.password_hash as string,
        googleSub: r.google_sub as string | null,
        createdAt: r.created_at as number,
      }
    : null

const toPendingCode = (r: Row | undefined): PendingCode | null =>
  r
    ? {
        id: r.id as string,
        kind: r.kind as PendingCode['kind'],
        email: r.email as string,
        codeHash: r.code_hash as string,
        attempts: r.attempts as number,
        sentAt: r.sent_at as number,
        expiresAt: r.expires_at as number,
        profile: r.profile_json ? (JSON.parse(r.profile_json as string) as PendingCode['profile']) : null,
        userId: r.user_id as string | null,
      }
    : null

const toRehearsal = (r: Row | undefined): RehearsalSession | null =>
  r
    ? {
        id: r.id as string,
        userId: r.user_id as string,
        scenarioId: r.scenario_id as string | null,
        dossierId: r.dossier_id as string | null,
        goalType: r.goal_type as RehearsalGoal,
        mode: r.mode as RehearsalMode,
        channel: r.channel === 'email' ? 'email' : 'chat',
        difficulty: r.difficulty as RehearsalDifficulty,
        chatLang: r.chat_lang === 'en' ? 'en' : 'vi',
        status: r.status as RehearsalStatus,
        activeNodeId: r.active_node_id as string | null,
        createdAt: r.created_at as number,
        updatedAt: r.updated_at as number,
      }
    : null

const toNote = (r: Row | undefined): StoredNote | null =>
  r
    ? {
        id: r.id as string,
        userId: r.user_id as string,
        kind: r.kind as NoteKind,
        title: r.title as string,
        content: r.content as string,
        dossierId: r.dossier_id as string | null,
        tags: JSON.parse(r.tags_json as string) as string[],
        createdAt: r.created_at as number,
        updatedAt: r.updated_at as number,
      }
    : null

const toDossier = (r: Row | undefined): StoredDossier | null =>
  r
    ? {
        id: r.id as string,
        userId: r.user_id as string,
        name: r.name as string,
        avatar: r.avatar as string | null,
        age: r.age as number | null,
        gender: r.gender as string | null,
        roleOrJob: r.role_or_job as string | null,
        likes: JSON.parse(r.likes_json as string) as string[],
        dislikes: JSON.parse(r.dislikes_json as string) as string[],
        commStyle: r.comm_style as CommStyle,
        defaultReason: r.default_reason as string | null,
        description: r.description as string | null,
        reasonDifficulty: r.reason_difficulty as RehearsalDifficulty,
        secretWish: r.secret_wish as string | null,
        hideSecretWish: r.hide_secret_wish === 1,
        chatLang: r.chat_lang as DossierLang,
        createdAt: r.created_at as number,
        updatedAt: r.updated_at as number,
      }
    : null

const toTurnNode = (r: Row): TurnNode => ({
  id: r.id as string,
  sessionId: r.session_id as string,
  parentNodeId: r.parent_node_id as string | null,
  turnIndex: r.turn_index as number,
  role: r.role as TurnNode['role'],
  payload: JSON.parse(r.channel_payload_json as string) as TurnNode['payload'],
  reasonCodes: JSON.parse(r.reason_codes_json as string) as string[],
  delta: r.delta as number,
  score: r.score as number,
  patience: r.patience as number | null,
  secretWishClaimed: r.secret_wish_claimed === 1,
  rollingSummary: r.rolling_summary as string | null,
  createdAt: r.created_at as number,
})

const toStoredGame = (r: Row | undefined): StoredGame | null =>
  r
    ? {
        id: r.id as string,
        scenarioId: r.scenario_id as string,
        difficulty: r.difficulty as Difficulty,
        score: r.score as number,
        turnsUsed: r.turns_used as number,
        hintsUsed: r.hints_used as number,
        hasGuessedWish: r.has_guessed_wish === 1,
        history: JSON.parse(r.history_json as string) as SavedMessage[],
      }
    : null

const toFinishedGame = (r: Row): FinishedGame => ({
  scenarioId: r.scenario_id as string,
  difficulty: r.difficulty as Difficulty,
  status: r.status as FinishedGame['status'],
  score: r.score as number,
  turnsUsed: r.turns_used as number,
  hintsUsed: r.hints_used as number,
  hasGuessedWish: r.has_guessed_wish === 1,
  endedAt: r.updated_at as number,
})

const toEntitlement = (r: Row | undefined): Entitlement | null =>
  r
    ? {
        userId: r.user_id as string,
        plan: r.plan as Plan,
        dailyTurnsUsed: r.daily_turns_used as number,
        dailyVisionUsed: r.daily_vision_used as number,
        quotaResetAt: r.quota_reset_at as number,
        byokEnabled: r.byok_enabled === 1,
      }
    : null

// Tên cột theo loại hạn mức: chỉ lấy từ bảng cố định này, không bao giờ ghép chuỗi từ dữ liệu ngoài vào SQL.
const QUOTA_COLUMN: Record<QuotaKind, 'daily_turns_used' | 'daily_vision_used'> = {
  turns: 'daily_turns_used',
  vision: 'daily_vision_used',
}

const isUniqueViolation = (err: unknown) => /UNIQUE constraint failed/.test((err as Error)?.message ?? '')

export function createSqliteStore(path: string): Store {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path, { timeout: 3000 })
  try {
    if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
    migrate(db, path)
  } catch (err) {
    db.close() // không đóng thì Windows khoá file, không sao lưu hay thay file được
    throw err
  }

  // node:sqlite đồng bộ: BEGIN…COMMIT bao trọn, không request nào chen vào giữa.
  function inTransaction<T>(fn: () => T): T {
    db.exec('BEGIN')
    try {
      const out = fn()
      db.exec('COMMIT')
      return out
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  const dossierValues = (d: DossierRecord) =>
    [
      d.name,
      d.avatar ?? null,
      d.age ?? null,
      d.gender ?? null,
      d.roleOrJob ?? null,
      JSON.stringify(d.likes),
      JSON.stringify(d.dislikes),
      d.commStyle,
      d.defaultReason ?? null,
      d.description ?? null,
      d.reasonDifficulty,
      d.secretWish,
      d.hideSecretWish ? 1 : 0,
      d.chatLang,
    ] as const

  function insertNode(id: string, sessionId: string, parentId: string | null, n: NewTurnNode, now: number) {
    db.prepare(
      `INSERT INTO turn_nodes (id, session_id, parent_node_id, turn_index, role, channel_payload_json, reason_codes_json,
         delta, score, patience, secret_wish_claimed, rolling_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      sessionId,
      parentId,
      n.turnIndex,
      n.role,
      JSON.stringify(n.payload),
      JSON.stringify(n.reasonCodes),
      n.delta,
      n.score,
      n.patience,
      n.secretWishClaimed ? 1 : 0,
      n.rollingSummary,
      now,
    )
  }

  const deleteStaleGames = (now: number) =>
    void db.prepare("DELETE FROM games WHERE status = 'playing' AND updated_at <= ?").run(now - GAME_KEEP_MS)

  return {
    createUser(u, now) {
      const user: User = { ...u, googleSub: u.googleSub ?? null, id: randomUUID(), createdAt: now }
      try {
        db.prepare(
          'INSERT INTO users (id, email, display_name, avatar, password_hash, created_at, google_sub) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(user.id, user.email, user.displayName, user.avatar, user.passwordHash, now, user.googleSub)
      } catch (err) {
        if (isUniqueViolation(err)) return null
        throw err
      }
      return user
    },
    findUserByEmail: (email) => toUser(db.prepare('SELECT * FROM users WHERE email = ?').get(email)),
    findUserById: (id) => toUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)),
    findUserByGoogleSub: (sub) => toUser(db.prepare('SELECT * FROM users WHERE google_sub = ?').get(sub)),
    linkGoogle: (userId, sub) =>
      db.prepare('UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL').run(sub, userId).changes === 1,
    updateProfile(id, p) {
      db.prepare('UPDATE users SET display_name = ?, avatar = ? WHERE id = ?').run(p.displayName, p.avatar, id)
    },
    setPasswordHash(id, hash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id)
    },
    deleteUser(id) {
      db.prepare('DELETE FROM users WHERE id = ?').run(id)
    },

    createSession(tokenHash, userId, now, expiresAt) {
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now) // dọn phiên cũ luôn tại đây
      db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
        tokenHash,
        userId,
        now,
        expiresAt,
      )
    },
    findSessionUser: (tokenHash, now) =>
      toUser(
        db
          .prepare(
            'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
          )
          .get(tokenHash, now),
      ),
    deleteSession(tokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash)
    },
    deleteUserSessions(userId, exceptTokenHash) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(userId, exceptTokenHash ?? '')
    },

    createPendingCode(p) {
      db.prepare('DELETE FROM pending_codes WHERE sent_at <= ?').run(p.sentAt - PENDING_KEEP_MS)
      const pending: PendingCode = { ...p, id: randomUUID(), attempts: 0 }
      db.prepare(
        `INSERT INTO pending_codes (id, kind, email, code_hash, sent_at, expires_at, profile_json, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        pending.id,
        p.kind,
        p.email,
        p.codeHash,
        p.sentAt,
        p.expiresAt,
        p.profile ? JSON.stringify(p.profile) : null,
        p.userId,
      )
      return pending
    },
    findPendingCode: (id) => toPendingCode(db.prepare('SELECT * FROM pending_codes WHERE id = ?').get(id)),
    findLatestRegistration: (email) =>
      toPendingCode(
        db
          .prepare("SELECT * FROM pending_codes WHERE email = ? AND kind = 'register' ORDER BY sent_at DESC, rowid DESC LIMIT 1")
          .get(email),
      ),
    replaceCode(id, next) {
      db.prepare('UPDATE pending_codes SET code_hash = ?, sent_at = ?, expires_at = ?, attempts = 0 WHERE id = ?').run(
        next.codeHash,
        next.sentAt,
        next.expiresAt,
        id,
      )
    },
    countAttempt(id) {
      const row = db.prepare('UPDATE pending_codes SET attempts = attempts + 1 WHERE id = ? RETURNING attempts').get(id)
      return (row?.attempts as number | undefined) ?? Infinity
    },
    deletePendingCode(id) {
      db.prepare('DELETE FROM pending_codes WHERE id = ?').run(id)
    },
    deleteRegistrations(email) {
      db.prepare("DELETE FROM pending_codes WHERE email = ? AND kind = 'register'").run(email)
    },

    createGame(userId, g, now) {
      deleteStaleGames(now)
      const id = randomUUID()
      try {
        db.prepare(
          'INSERT INTO games (id, user_id, scenario_id, difficulty, score, history_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(id, userId, g.scenarioId, g.difficulty, g.score, JSON.stringify(g.history), now)
      } catch (err) {
        if (isUniqueViolation(err)) return null
        throw err
      }
      return { ...g, id, turnsUsed: 0, hintsUsed: 0, hasGuessedWish: false }
    },
    findCurrentGame(userId, now) {
      deleteStaleGames(now)
      return toStoredGame(db.prepare("SELECT * FROM games WHERE user_id = ? AND status = 'playing'").get(userId))
    },
    abandonCurrentGame(userId) {
      db.prepare("DELETE FROM games WHERE user_id = ? AND status = 'playing'").run(userId)
    },
    saveTurn(gameId, t, now) {
      const history = t.status === 'playing' ? t.history : [] // hết ván: không giữ nội dung chat
      const { changes } = db
        .prepare(
          `UPDATE games SET score = ?, status = ?, history_json = ?, updated_at = ?, turns_used = turns_used + 1,
             has_guessed_wish = max(has_guessed_wish, ?)
           WHERE id = ? AND status = 'playing' AND turns_used = ?`,
        )
        .run(t.score, t.status, JSON.stringify(history), now, t.hasGuessedWish ? 1 : 0, gameId, t.expectedTurnsUsed)
      return changes === 1
    },
    countHint(gameId) {
      db.prepare("UPDATE games SET hints_used = hints_used + 1 WHERE id = ? AND status = 'playing'").run(gameId)
    },
    listFinishedGames: (userId) =>
      db
        .prepare("SELECT * FROM games WHERE user_id = ? AND status <> 'playing' ORDER BY updated_at, rowid")
        .all(userId)
        .map(toFinishedGame),

    getSettings(userId) {
      const row = db.prepare('SELECT json FROM settings WHERE user_id = ?').get(userId)
      return row ? (JSON.parse(row.json as string) as unknown) : null
    },
    saveSettings(userId, settings, now) {
      db.prepare(
        `INSERT INTO settings (user_id, json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
      ).run(userId, JSON.stringify(settings), now)
    },

    getEntitlement: (userId) => toEntitlement(db.prepare('SELECT * FROM entitlements WHERE user_id = ?').get(userId)),
    setPlan(userId, plan, byokEnabled, now) {
      db.prepare(
        `INSERT INTO entitlements (user_id, plan, byok_enabled, quota_reset_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET plan = excluded.plan, byok_enabled = excluded.byok_enabled`,
      ).run(userId, plan, byokEnabled ? 1 : 0, now)
    },
    consumeQuota(userId, kind, limit, now, nextResetAt) {
      const col = QUOTA_COLUMN[kind]
      const other = QUOTA_COLUMN[kind === 'turns' ? 'vision' : 'turns']
      if (limit !== null && limit <= 0) {
        const cur = toEntitlement(db.prepare('SELECT * FROM entitlements WHERE user_id = ?').get(userId))
        return { isAllowed: false, used: cur ? (kind === 'turns' ? cur.dailyTurnsUsed : cur.dailyVisionUsed) : 0, resetAt: cur?.quotaResetAt ?? nextResetAt }
      }
      // Dòng mới: mốc reset = now, nên lần trừ đầu tiên đi nhánh "qua mốc" và đặt mốc thật là nextResetAt.
      db.prepare('INSERT OR IGNORE INTO entitlements (user_id, quota_reset_at) VALUES (?, ?)').run(userId, now)
      const row = db
        .prepare(
          `UPDATE entitlements SET
             ${col} = CASE WHEN quota_reset_at <= :now THEN 1 ELSE ${col} + 1 END,
             ${other} = CASE WHEN quota_reset_at <= :now THEN 0 ELSE ${other} END,
             quota_reset_at = CASE WHEN quota_reset_at <= :now THEN :next ELSE quota_reset_at END
           WHERE user_id = :userId AND (quota_reset_at <= :now OR :limit IS NULL OR ${col} < :limit)
           RETURNING ${col} AS used, quota_reset_at AS reset_at`,
        )
        .get({ now, next: nextResetAt, userId, limit: limit ?? null })
      if (row) return { isAllowed: true, used: row.used as number, resetAt: row.reset_at as number }
      const cur = toEntitlement(db.prepare('SELECT * FROM entitlements WHERE user_id = ?').get(userId))!
      return { isAllowed: false, used: kind === 'turns' ? cur.dailyTurnsUsed : cur.dailyVisionUsed, resetAt: cur.quotaResetAt }
    },
    refundQuota(userId, kind) {
      const col = QUOTA_COLUMN[kind]
      db.prepare(`UPDATE entitlements SET ${col} = max(${col} - 1, 0) WHERE user_id = ?`).run(userId)
    },

    createRehearsal(r, opening, now) {
      const channel = r.channel ?? 'chat'
      const id = randomUUID()
      const nodeId = randomUUID()
      inTransaction(() => {
        db.prepare(
          `INSERT INTO rehearsal_sessions (id, user_id, scenario_id, dossier_id, goal_type, mode, channel, difficulty, chat_lang, is_ephemeral, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        ).run(id, r.userId, r.scenarioId, r.dossierId, r.goalType, r.mode, channel, r.difficulty, r.chatLang, now, now)
        insertNode(nodeId, id, null, opening, now)
        db.prepare('UPDATE rehearsal_sessions SET active_node_id = ? WHERE id = ?').run(nodeId, id)
      })
      return { ...r, channel, id, status: 'playing', activeNodeId: nodeId, createdAt: now, updatedAt: now }
    },
    findRehearsal: (id, userId) =>
      toRehearsal(db.prepare('SELECT * FROM rehearsal_sessions WHERE id = ? AND user_id = ?').get(id, userId)),
    listActivePath(sessionId) {
      const rows = db
        .prepare(
          `WITH RECURSIVE path(id) AS (
             SELECT active_node_id FROM rehearsal_sessions WHERE id = :sid
             UNION ALL
             SELECT t.parent_node_id FROM turn_nodes t JOIN path p ON t.id = p.id WHERE t.parent_node_id IS NOT NULL
           )
           SELECT t.* FROM turn_nodes t JOIN path p ON t.id = p.id WHERE t.session_id = :sid ORDER BY t.turn_index, t.role = 'partner'`,
        )
        .all({ sid: sessionId })
      return rows.map(toTurnNode)
    },
    appendRehearsalTurn(sessionId, expectedActiveNodeId, user, partner, status, now) {
      const userId = randomUUID()
      const partnerId = randomUUID()
      return inTransaction(() => {
        const { changes } = db
          .prepare(
            `UPDATE rehearsal_sessions SET active_node_id = ?, status = ?, updated_at = ?
             WHERE id = ? AND active_node_id = ? AND status = 'playing' AND is_ephemeral = 0`,
          )
          .run(partnerId, status, now, sessionId, expectedActiveNodeId)
        if (changes !== 1) return null
        insertNode(userId, sessionId, expectedActiveNodeId, user, now)
        insertNode(partnerId, sessionId, userId, partner, now)
        return { userNodeId: userId, partnerNodeId: partnerId }
      })
    },
    listRehearsalNodes: (sessionId) =>
      db.prepare('SELECT * FROM turn_nodes WHERE session_id = ? ORDER BY created_at, turn_index, role = \'partner\'').all(sessionId).map(toTurnNode),
    setRehearsalActiveNode(sessionId, expectedActiveNodeId, toNodeId, now) {
      const { changes } = db
        .prepare(
          `UPDATE rehearsal_sessions SET active_node_id = :to, status = 'playing', updated_at = :now
           WHERE id = :sid AND active_node_id = :expected AND is_ephemeral = 0
             AND EXISTS (SELECT 1 FROM turn_nodes WHERE id = :to AND session_id = :sid)`,
        )
        .run({ to: toNodeId, now, sid: sessionId, expected: expectedActiveNodeId })
      return changes === 1
    },

    listDossiers: (userId) =>
      db.prepare('SELECT * FROM dossiers WHERE user_id = ? ORDER BY updated_at DESC, id').all(userId).map((r) => toDossier(r)!),
    findDossier: (id, userId) => toDossier(db.prepare('SELECT * FROM dossiers WHERE id = ? AND user_id = ?').get(id, userId)),
    createDossier(userId, d, now) {
      const id = randomUUID()
      db.prepare(
        `INSERT INTO dossiers (id, user_id, name, avatar, age, gender, role_or_job, likes_json, dislikes_json, comm_style,
           default_reason, description, reason_difficulty, secret_wish, hide_secret_wish, chat_lang, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, userId, ...dossierValues(d), now, now)
      return { ...d, id, userId, createdAt: now, updatedAt: now }
    },
    updateDossier(id, userId, d, now) {
      const { changes } = db
        .prepare(
          `UPDATE dossiers SET name = ?, avatar = ?, age = ?, gender = ?, role_or_job = ?, likes_json = ?, dislikes_json = ?,
             comm_style = ?, default_reason = ?, description = ?, reason_difficulty = ?, secret_wish = ?, hide_secret_wish = ?,
             chat_lang = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`,
        )
        .run(...dossierValues(d), now, id, userId)
      return changes === 1 ? toDossier(db.prepare('SELECT * FROM dossiers WHERE id = ?').get(id)) : null
    },
    deleteDossier: (id, userId) => db.prepare('DELETE FROM dossiers WHERE id = ? AND user_id = ?').run(id, userId).changes === 1,

    listNotes: (userId, dossierId) =>
      (dossierId === undefined
        ? db.prepare('SELECT * FROM user_notes WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC, rowid DESC').all(userId)
        : db.prepare('SELECT * FROM user_notes WHERE user_id = ? AND dossier_id = ? ORDER BY updated_at DESC, created_at DESC, rowid DESC').all(userId, dossierId)
      ).map((r) => toNote(r)!),
    findNote: (id, userId) => toNote(db.prepare('SELECT * FROM user_notes WHERE id = ? AND user_id = ?').get(id, userId)),
    countNotes: (userId) => Number(db.prepare('SELECT COUNT(*) AS n FROM user_notes WHERE user_id = ?').get(userId)?.n ?? 0),
    createNote(userId, n, now) {
      const id = randomUUID()
      db.prepare(
        `INSERT INTO user_notes (id, user_id, dossier_id, kind, title, content, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, userId, n.dossierId, n.kind, n.title, n.content, JSON.stringify(n.tags), now, now)
      return { ...n, tags: [...n.tags], id, userId, createdAt: now, updatedAt: now }
    },
    updateNote(id, userId, n, now) {
      const { changes } = db
        .prepare('UPDATE user_notes SET dossier_id = ?, kind = ?, title = ?, content = ?, tags_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
        .run(n.dossierId, n.kind, n.title, n.content, JSON.stringify(n.tags), now, id, userId)
      return changes === 1 ? toNote(db.prepare('SELECT * FROM user_notes WHERE id = ?').get(id)) : null
    },
    deleteNote: (id, userId) => db.prepare('DELETE FROM user_notes WHERE id = ? AND user_id = ?').run(id, userId).changes === 1,

    close: () => db.close(),
  }
}

export const DEFAULT_DB_PATH = 'data/app.db'

// Công tắc an toàn: ACCOUNTS_ENABLED=false, hoặc DB hỏng, thì game vẫn chạy cho khách như v1.
export function createStoreFromEnv(env: NodeJS.ProcessEnv = process.env): Store | null {
  if (env.ACCOUNTS_ENABLED === 'false') {
    console.log('[db] ACCOUNTS_ENABLED=false -> chỉ chơi khách')
    return null
  }
  try {
    return createSqliteStore(env.DB_PATH || DEFAULT_DB_PATH)
  } catch (err) {
    console.error('[db] không mở được DB -> tắt tài khoản, vẫn cho chơi khách:', (err as Error).message)
    return null
  }
}
