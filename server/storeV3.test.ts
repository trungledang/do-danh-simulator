import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSqliteStore, migrate, MIGRATIONS, type Store } from './store'

// v3.0 W0: bảng mới của blueprint §3.1. Chỉ thêm, không đụng bảng v2.
const NOW = 1_800_000_000_000
const DAY = 24 * 60 * 60_000
const ban = { email: 'ban@example.com', displayName: 'Phở Bò', avatar: '🍜', passwordHash: 'h1' } as const
const V3_TABLES = ['dossiers', 'rehearsal_sessions', 'turn_nodes', 'user_notes', 'entitlements']

const tablesOf = (db: DatabaseSync) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((r) => r.name)
const columnsOf = (db: DatabaseSync, table: string) =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name)

function freshDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  migrate(db, ':memory:')
  return db
}

function seed(db: DatabaseSync) {
  db.prepare("INSERT INTO users (id, email, display_name, avatar, password_hash, created_at) VALUES ('u1', 'a@b.c', 'A', '🍜', 'h', 1)").run()
  db.prepare("INSERT INTO dossiers (id, user_id, name, created_at, updated_at) VALUES ('d1', 'u1', 'Linh', 1, 1)").run()
  db.prepare("INSERT INTO rehearsal_sessions (id, user_id, dossier_id, difficulty, created_at, updated_at) VALUES ('s1', 'u1', 'd1', 'boss', 1, 1)").run()
  const node = db.prepare(
    "INSERT INTO turn_nodes (id, session_id, parent_node_id, turn_index, role, channel_payload_json, score, created_at) VALUES (?, 's1', ?, ?, ?, '[]', 30, 1)",
  )
  node.run('n0', null, 0, 'partner')
  node.run('n1', 'n0', 1, 'user')
  node.run('n2', 'n1', 1, 'partner')
  node.run('n1b', 'n0', 1, 'user') // nhánh rẽ từ cùng lượt mở đầu
  db.prepare("INSERT INTO user_notes (id, user_id, dossier_id, kind, title, content, created_at, updated_at) VALUES ('m1', 'u1', 'd1', 'phrase', 't', 'c', 1, 1)").run()
  db.prepare("INSERT INTO entitlements (user_id, quota_reset_at) VALUES ('u1', 1)").run()
}

describe('migration v3.0 (W0)', () => {
  it('tạo đủ 5 bảng mới với đúng các cột theo blueprint', () => {
    const db = freshDb()
    expect(tablesOf(db)).toEqual(expect.arrayContaining(V3_TABLES))
    expect(columnsOf(db, 'dossiers')).toEqual(expect.arrayContaining([
      'id', 'user_id', 'name', 'avatar', 'age', 'gender', 'role_or_job', 'likes_json', 'dislikes_json', 'comm_style',
      'default_reason', 'description', 'reason_difficulty', 'secret_wish', 'hide_secret_wish', 'chat_lang', 'created_at', 'updated_at',
    ]))
    expect(columnsOf(db, 'rehearsal_sessions')).toEqual(expect.arrayContaining([
      'id', 'user_id', 'scenario_id', 'dossier_id', 'channel', 'goal_type', 'mode', 'difficulty', 'chat_lang', 'is_ephemeral',
      'active_node_id', 'status', 'created_at', 'updated_at',
    ]))
    expect(columnsOf(db, 'turn_nodes')).toEqual(expect.arrayContaining([
      'id', 'session_id', 'parent_node_id', 'branch_label', 'turn_index', 'role', 'channel_payload_json', 'signals_json',
      'evidence_json', 'reason_codes_json', 'delta', 'score', 'patience', 'secret_wish_claimed', 'rolling_summary', 'created_at',
    ]))
    expect(columnsOf(db, 'user_notes')).toEqual(expect.arrayContaining(['id', 'user_id', 'dossier_id', 'kind', 'title', 'content', 'tags_json', 'created_at', 'updated_at']))
    expect(columnsOf(db, 'entitlements')).toEqual(['user_id', 'plan', 'daily_turns_used', 'daily_vision_used', 'quota_reset_at', 'byok_enabled'])
    db.close()
  })

  it('chỉ thêm: các bảng và cột v2 còn nguyên', () => {
    const db = freshDb()
    expect(tablesOf(db)).toEqual(expect.arrayContaining(['users', 'sessions', 'settings', 'pending_codes', 'games']))
    expect(columnsOf(db, 'games')).toEqual(expect.arrayContaining(['history_json', 'has_guessed_wish', 'turns_used']))
    expect(columnsOf(db, 'users')).toContain('google_sub')
    db.close()
  })

  it('nâng từ DB v2 (phiên bản 4) có dữ liệu: dữ liệu cũ còn, bảng mới xuất hiện', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db, ':memory:', MIGRATIONS.slice(0, 4))
    db.prepare("INSERT INTO users (id, email, display_name, avatar, password_hash, created_at) VALUES ('u1', 'a@b.c', 'A', '🍜', 'h', 1)").run()
    migrate(db, ':memory:')
    expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(MIGRATIONS.length)
    expect(db.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(1)
    expect(tablesOf(db)).toEqual(expect.arrayContaining(V3_TABLES))
    db.close()
  })

  it.each([
    ["dossiers comm_style lạ", "INSERT INTO dossiers (id, user_id, name, comm_style, created_at, updated_at) VALUES ('x', 'u1', 'n', 'hacker', 1, 1)"],
    ["dossiers độ khó lạ", "INSERT INTO dossiers (id, user_id, name, reason_difficulty, created_at, updated_at) VALUES ('x', 'u1', 'n', 'god', 1, 1)"],
    ['phiên goal_type lạ', "INSERT INTO rehearsal_sessions (id, user_id, goal_type, difficulty, created_at, updated_at) VALUES ('x', 'u1', 'flirt', 'easy', 1, 1)"],
    ['phiên is_ephemeral ngoài 0/1', "INSERT INTO rehearsal_sessions (id, user_id, difficulty, is_ephemeral, created_at, updated_at) VALUES ('x', 'u1', 'easy', 2, 1, 1)"],
    ['nút điểm > 100 (client gửi giả score 99+)', "INSERT INTO turn_nodes (id, session_id, turn_index, role, channel_payload_json, score, created_at) VALUES ('x', 's1', 1, 'user', '[]', 101, 1)"],
    ['nút có vai lạ', "INSERT INTO turn_nodes (id, session_id, turn_index, role, channel_payload_json, score, created_at) VALUES ('x', 's1', 1, 'system', '[]', 1, 1)"],
    ['ghi chú kind lạ', "INSERT INTO user_notes (id, user_id, kind, title, content, created_at, updated_at) VALUES ('x', 'u1', 'spam', 't', 'c', 1, 1)"],
    ['gói lạ', "UPDATE entitlements SET plan = 'vip' WHERE user_id = 'u1'"],
    ['hạn mức âm', "UPDATE entitlements SET daily_turns_used = -1 WHERE user_id = 'u1'"],
    ['hồ sơ của người không tồn tại', "INSERT INTO dossiers (id, user_id, name, created_at, updated_at) VALUES ('x', 'khong-co', 'n', 1, 1)"],
  ])('DB tự chặn dữ liệu sai: %s', (_name, sql) => {
    const db = freshDb()
    seed(db)
    expect(() => db.exec(sql)).toThrow()
    db.close()
  })

  it('xoá một nút thì cả cây con biến mất, nhánh anh em còn nguyên', () => {
    const db = freshDb()
    seed(db)
    db.prepare("DELETE FROM turn_nodes WHERE id = 'n1'").run()
    const left = (db.prepare('SELECT id FROM turn_nodes ORDER BY id').all() as { id: string }[]).map((r) => r.id)
    expect(left).toEqual(['n0', 'n1b'])
    db.close()
  })

  it('xoá hồ sơ người quen: ghi chú về người đó mất theo, phiên tập còn nhưng bỏ liên kết', () => {
    const db = freshDb()
    seed(db)
    db.prepare("DELETE FROM dossiers WHERE id = 'd1'").run()
    expect(db.prepare('SELECT count(*) AS n FROM user_notes').get()?.n).toBe(0)
    expect(db.prepare("SELECT dossier_id FROM rehearsal_sessions WHERE id = 's1'").get()?.dossier_id).toBeNull()
    db.close()
  })

  it('xoá tài khoản thì mọi dữ liệu v3 của người đó đi theo', () => {
    const db = freshDb()
    seed(db)
    db.prepare("DELETE FROM users WHERE id = 'u1'").run()
    for (const t of V3_TABLES) expect(db.prepare(`SELECT count(*) AS n FROM ${t}`).get()?.n, t).toBe(0)
    db.close()
  })
})

describe('Store: hạn mức theo ngày (entitlements)', () => {
  let store: Store
  let userId: string
  beforeEach(() => {
    store = createSqliteStore(':memory:')
    userId = store.createUser(ban, NOW)!.id
  })
  afterEach(() => store.close())

  it('chưa có dòng nào thì trả null', () => expect(store.getEntitlement(userId)).toBeNull())

  it('trừ đến hạn mức thì dừng, không vượt; lượt bị từ chối không bị trừ', () => {
    for (let i = 1; i <= 3; i++) expect(store.consumeQuota(userId, 'turns', 3, NOW, NOW + DAY)).toEqual({ isAllowed: true, used: i, resetAt: NOW + DAY })
    expect(store.consumeQuota(userId, 'turns', 3, NOW + 1, NOW + DAY)).toEqual({ isAllowed: false, used: 3, resetAt: NOW + DAY })
    expect(store.getEntitlement(userId)).toMatchObject({ plan: 'free', dailyTurnsUsed: 3, dailyVisionUsed: 0 })
  })

  it('qua mốc reset thì đếm lại từ 1 và đặt mốc mới, cả hai loại hạn mức đều về 0', () => {
    store.consumeQuota(userId, 'vision', 5, NOW, NOW + DAY)
    store.consumeQuota(userId, 'turns', 1, NOW, NOW + DAY)
    expect(store.consumeQuota(userId, 'turns', 1, NOW + 10, NOW + DAY).isAllowed).toBe(false)
    expect(store.consumeQuota(userId, 'turns', 1, NOW + DAY, NOW + 2 * DAY)).toEqual({ isAllowed: true, used: 1, resetAt: NOW + 2 * DAY })
    expect(store.getEntitlement(userId)?.dailyVisionUsed).toBe(0)
  })

  it('hạn mức và ảnh đếm riêng', () => {
    store.consumeQuota(userId, 'turns', 10, NOW, NOW + DAY)
    store.consumeQuota(userId, 'vision', 10, NOW, NOW + DAY)
    store.consumeQuota(userId, 'vision', 10, NOW, NOW + DAY)
    expect(store.getEntitlement(userId)).toMatchObject({ dailyTurnsUsed: 1, dailyVisionUsed: 2 })
  })

  it('limit null = không giới hạn; limit 0 = không bao giờ được', () => {
    for (let i = 0; i < 50; i++) store.consumeQuota(userId, 'turns', null, NOW, NOW + DAY)
    expect(store.getEntitlement(userId)?.dailyTurnsUsed).toBe(50)
    expect(store.consumeQuota(userId, 'vision', 0, NOW, NOW + DAY).isAllowed).toBe(false)
    expect(store.getEntitlement(userId)?.dailyVisionUsed).toBe(0)
  })

  it('trả lại lượt khi AI lỗi, không xuống dưới 0', () => {
    store.consumeQuota(userId, 'turns', 5, NOW, NOW + DAY)
    store.refundQuota(userId, 'turns')
    store.refundQuota(userId, 'turns')
    expect(store.getEntitlement(userId)?.dailyTurnsUsed).toBe(0)
  })

  it('đổi gói giữ nguyên số đã dùng', () => {
    store.consumeQuota(userId, 'turns', 5, NOW, NOW + DAY)
    store.setPlan(userId, 'pro', true, NOW)
    expect(store.getEntitlement(userId)).toMatchObject({ plan: 'pro', byokEnabled: true, dailyTurnsUsed: 1 })
  })
})

describe('Store v3 trên file', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'do-danh-v3-'))
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true, force: true })
  })

  it('hai kết nối cùng trừ hạn mức vẫn không vượt (một câu lệnh UPDATE có điều kiện)', () => {
    const path = join(dir, 'app.db')
    const a = createSqliteStore(path)
    const b = createSqliteStore(path)
    const userId = a.createUser(ban, NOW)!.id
    const results = [a, b, a, b, a, b].map((s) => s.consumeQuota(userId, 'turns', 4, NOW, NOW + DAY).isAllowed)
    expect(results.filter(Boolean)).toHaveLength(4)
    a.close()
    b.close()
  })
})
