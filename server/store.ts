import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Avatar } from '../shared/contract'

// Mọi truy cập DB đi qua interface này (giống Llm), để test tiêm DB trong bộ nhớ.
// Hàm đồng bộ vì node:sqlite đồng bộ: mỗi thao tác chạy trọn vẹn, không bị request khác chen ngang.
// Thời gian (ms) do nơi gọi truyền vào, để test được việc hết hạn.

export interface User {
  id: string
  email: string // đã normalizeEmail
  displayName: string
  avatar: Avatar
  passwordHash: string
  createdAt: number
}

export interface Store {
  /** null nếu email đã có tài khoản */
  createUser(u: Omit<User, 'id' | 'createdAt'>, now: number): User | null
  findUserByEmail(email: string): User | null
  findUserById(id: string): User | null
  updateProfile(id: string, p: { displayName: string; avatar: Avatar }): void
  setPasswordHash(id: string, hash: string): void
  /** Xoá tài khoản và mọi dữ liệu liên quan (khoá ngoại ON DELETE CASCADE) */
  deleteUser(id: string): void

  createSession(tokenHash: string, userId: string, now: number, expiresAt: number): void
  findSessionUser(tokenHash: string, now: number): User | null
  deleteSession(tokenHash: string): void
  /** Đăng xuất mọi thiết bị, trừ phiên `exceptTokenHash` nếu có */
  deleteUserSessions(userId: string, exceptTokenHash?: string): void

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
]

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
        createdAt: r.created_at as number,
      }
    : null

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

  return {
    createUser(u, now) {
      const user: User = { ...u, id: randomUUID(), createdAt: now }
      try {
        db.prepare(
          'INSERT INTO users (id, email, display_name, avatar, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(user.id, user.email, user.displayName, user.avatar, user.passwordHash, now)
      } catch (err) {
        if (isUniqueViolation(err)) return null
        throw err
      }
      return user
    },
    findUserByEmail: (email) => toUser(db.prepare('SELECT * FROM users WHERE email = ?').get(email)),
    findUserById: (id) => toUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)),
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
