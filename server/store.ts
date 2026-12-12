import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Avatar, Difficulty, FinishedGame, GameStatus, SavedGame, SavedMessage } from '../shared/contract'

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

  close(): void
}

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
