import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSqliteStore, createStoreFromEnv, migrate, MIGRATIONS, type Store } from './store'

const NOW = 1_800_000_000_000
const ban = { email: 'ban@example.com', displayName: 'Phở Bò', avatar: '🍜', passwordHash: 'h1' } as const

describe('Store trong bộ nhớ', () => {
  let store: Store
  beforeEach(() => {
    store = createSqliteStore(':memory:')
  })
  afterEach(() => store.close())

  it('tạo rồi tìm người chơi theo email và id', () => {
    const u = store.createUser(ban, NOW)!
    expect(store.findUserByEmail('ban@example.com')).toEqual(u)
    expect(store.findUserById(u.id)).toMatchObject({ ...ban, createdAt: NOW })
    expect(store.findUserByEmail('la@example.com')).toBeNull()
  })

  it('email trùng thì trả null, không ghi đè người cũ', () => {
    store.createUser(ban, NOW)
    expect(store.createUser({ ...ban, displayName: 'Kẻ mạo danh' }, NOW)).toBeNull()
    expect(store.findUserByEmail(ban.email)?.displayName).toBe('Phở Bò')
  })

  it('chuỗi độc trong dữ liệu không chạy thành SQL', () => {
    const evil = "x'); DROP TABLE users;--"
    const u = store.createUser({ ...ban, displayName: evil }, NOW)!
    expect(store.findUserById(u.id)?.displayName).toBe(evil)
    expect(store.findUserByEmail("' OR 1=1 --")).toBeNull()
  })

  it('phiên: đúng hạn thì ra người chơi, hết hạn hoặc đã xoá thì null', () => {
    const u = store.createUser(ban, NOW)!
    store.createSession('t1', u.id, NOW, NOW + 100)
    expect(store.findSessionUser('t1', NOW + 99)?.id).toBe(u.id)
    expect(store.findSessionUser('t1', NOW + 100)).toBeNull()
    store.deleteSession('t1')
    expect(store.findSessionUser('t1', NOW)).toBeNull()
  })

  it('đăng xuất các thiết bị khác nhưng giữ phiên hiện tại', () => {
    const u = store.createUser(ban, NOW)!
    for (const t of ['a', 'b', 'c']) store.createSession(t, u.id, NOW, NOW + 100)
    store.deleteUserSessions(u.id, 'b')
    expect(['a', 'b', 'c'].map((t) => store.findSessionUser(t, NOW) !== null)).toEqual([false, true, false])
    store.deleteUserSessions(u.id)
    expect(store.findSessionUser('b', NOW)).toBeNull()
  })

  it('cài đặt: chưa có thì null, lưu đè được', () => {
    const u = store.createUser(ban, NOW)!
    expect(store.getSettings(u.id)).toBeNull()
    store.saveSettings(u.id, { volume: 10 }, NOW)
    store.saveSettings(u.id, { volume: 20 }, NOW)
    expect(store.getSettings(u.id)).toEqual({ volume: 20 })
  })

  it('xoá tài khoản thì mất luôn phiên và cài đặt, người khác không ảnh hưởng', () => {
    const u = store.createUser(ban, NOW)!
    const other = store.createUser({ ...ban, email: 'khac@example.com' }, NOW)!
    store.createSession('t1', u.id, NOW, NOW + 100)
    store.createSession('t2', other.id, NOW, NOW + 100)
    store.saveSettings(u.id, { volume: 10 }, NOW)
    store.deleteUser(u.id)
    expect(store.findUserByEmail(ban.email)).toBeNull()
    expect(store.findSessionUser('t1', NOW)).toBeNull()
    expect(store.getSettings(u.id)).toBeNull()
    expect(store.findSessionUser('t2', NOW)?.id).toBe(other.id)
  })

  describe('ván chơi', () => {
    const start = { scenarioId: 'me-diem-thap', difficulty: 'medium', score: 30, history: [{ role: 'partner', text: 'Con ra đây.' }] } as const
    const turn = { expectedTurnsUsed: 0, score: 49, status: 'playing', hasGuessedWish: true, history: [...start.history] } as const
    const startGame = (userId: string, now = NOW) => store.createGame(userId, { ...start, history: [...start.history] }, now)
    let userId: string
    beforeEach(() => {
      userId = store.createUser(ban, NOW)!.id
    })

    it('mỗi người chỉ một ván dở; bỏ ván cũ thì tạo được ván mới', () => {
      const game = startGame(userId)!
      expect(startGame(userId)).toBeNull()
      expect(store.findCurrentGame(userId, NOW)).toEqual(game)
      store.abandonCurrentGame(userId)
      expect(startGame(userId)).not.toBeNull()
      expect(store.listFinishedGames(userId)).toEqual([]) // ván bỏ không tính thua
    })

    it('hai lần ghi cùng một lượt: chỉ lần đầu được tính', () => {
      const { id } = startGame(userId)!
      expect(store.saveTurn(id, { ...turn, history: [] }, NOW)).toBe(true)
      expect(store.saveTurn(id, { ...turn, history: [], score: 99 }, NOW)).toBe(false)
      expect(store.findCurrentGame(userId, NOW)).toMatchObject({ score: 49, turnsUsed: 1, hasGuessedWish: true })
    })

    it('hết ván: lưu kết quả, vẫn nhớ đã chạm điều thầm mong từ lượt trước', () => {
      const { id } = startGame(userId)!
      store.countHint(id)
      store.saveTurn(id, { ...turn, history: [] }, NOW)
      store.saveTurn(id, { expectedTurnsUsed: 1, score: 100, status: 'won', hasGuessedWish: false, history: [] }, NOW + 5)
      expect(store.findCurrentGame(userId, NOW)).toBeNull()
      expect(store.listFinishedGames(userId)).toEqual([
        { scenarioId: 'me-diem-thap', difficulty: 'medium', status: 'won', score: 100, turnsUsed: 2, hintsUsed: 1, hasGuessedWish: true, endedAt: NOW + 5 },
      ])
    })

    it('ván dở quá 24 giờ bị dọn, không tính thua; xoá tài khoản thì mất mọi ván', () => {
      const day = 24 * 60 * 60_000
      startGame(userId)
      expect(store.findCurrentGame(userId, NOW + day - 1)).not.toBeNull()
      expect(store.findCurrentGame(userId, NOW + day)).toBeNull()
      const { id } = startGame(userId)!
      store.saveTurn(id, { ...turn, status: 'lost', score: 0, history: [] }, NOW)
      expect(store.listFinishedGames(userId)).toHaveLength(1)
      store.deleteUser(userId)
      expect(store.listFinishedGames(userId)).toEqual([])
    })
  })
})

describe('Store trên file', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'do-danh-'))
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true, force: true })
  })

  it('tự tạo thư mục, đóng mở lại vẫn còn dữ liệu', () => {
    const path = join(dir, 'con', 'app.db')
    const a = createSqliteStore(path)
    a.createUser(ban, NOW)
    a.close()
    const b = createSqliteStore(path)
    expect(b.findUserByEmail(ban.email)?.displayName).toBe('Phở Bò')
    b.close()
  })

  it('nâng cấp cấu trúc: giữ dữ liệu và sao lưu bản cũ trước', () => {
    const path = join(dir, 'app.db')
    const store = createSqliteStore(path)
    store.createUser(ban, NOW)
    store.close()

    const next = [...MIGRATIONS, 'CREATE TABLE moi (id INTEGER) STRICT;']
    const db = new DatabaseSync(path)
    migrate(db, path, next)
    expect(db.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(1)
    db.close()

    const bak = readdirSync(dir).filter((f) => f.endsWith('.bak'))
    expect(bak).toHaveLength(1)
    const old = new DatabaseSync(join(dir, bak[0]))
    expect(old.prepare('SELECT email FROM users').get()?.email).toBe(ban.email)
    old.close()

    // Revert về code cũ: vẫn mở được DB mới hơn
    const again = createSqliteStore(path)
    expect(again.findUserByEmail(ban.email)).not.toBeNull()
    again.close()
  })

  it('hết ván thì nội dung chat biến mất khỏi file DB', () => {
    const path = join(dir, 'app.db')
    const store = createSqliteStore(path)
    const user = store.createUser(ban, NOW)!
    const message = { role: 'user' as const, text: 'bí mật của tôi' }
    const game = store.createGame(user.id, { scenarioId: 's', difficulty: 'easy', score: 40, history: [message] }, NOW)!
    store.saveTurn(game.id, { expectedTurnsUsed: 0, score: 0, status: 'lost', hasGuessedWish: false, history: [message] }, NOW)
    store.close()
    const db = new DatabaseSync(path)
    expect(db.prepare('SELECT history_json FROM games').get()?.history_json).toBe('[]')
    db.close()
  })

  it('nâng cấp lỗi giữa chừng thì quay lại nguyên trạng', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db, ':memory:')
    expect(() => migrate(db, ':memory:', [...MIGRATIONS, 'CREATE TABLE dang_do (id INTEGER) STRICT; SAI CU PHAP;'])).toThrow()
    expect(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'dang_do'").get()?.n).toBe(0)
    expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(MIGRATIONS.length)
    db.close()
  })

  it('công tắc: ACCOUNTS_ENABLED=false hoặc DB hỏng thì trả null, không ném lỗi', () => {
    expect(createStoreFromEnv({ ACCOUNTS_ENABLED: 'false' })).toBeNull()
    const bad = join(dir, 'hong.db')
    writeFileSync(bad, 'đây không phải file sqlite'.repeat(50))
    expect(createStoreFromEnv({ DB_PATH: bad })).toBeNull()
    const ok = createStoreFromEnv({ DB_PATH: ':memory:' })
    expect(ok).not.toBeNull()
    ok?.close()
  })
})
