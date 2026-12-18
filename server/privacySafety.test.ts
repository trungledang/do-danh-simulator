import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutopsyResponse, PreSendResponse, RehearsalState, RehearsalTurnResponse } from '../shared/contract'
import { createTestApp } from './account/testHelpers'
import { createApp } from './app'
import { createEntitlementService, DEFAULT_POLICY } from './billing/entitlements'
import { createMockLlm, type Llm, type LlmRequest } from './llm'

// F63 (v3.0 W4): bằng chứng riêng tư và an toàn mà bản rà soát yêu cầu, đọc thẳng SQLite chứ không tin API.
// - Ca 22 (blueprint §7): phiên "không lưu" (isEphemeral) và phiên khách không để lại dòng nào trong DB,
//   kể cả sau lượt khủng hoảng, /api/presend và /api/rehearsal/autopsy.
// - Ca 21: câu khủng hoảng qua /api/rehearsal/turn → bảng hỗ trợ (111 ở VI), không gọi AI, không trừ lượt, không lưu.

/** Chuỗi đánh dấu nằm trong mọi lời người chơi gửi: không bảng nào được chứa nó. */
const MARKER = 'ZQX-riengtu-7781'
const CONTENT_TABLES = ['rehearsal_sessions', 'turn_nodes', 'user_notes', 'dossiers'] as const

/** AI giả (mock) có ghi lại mọi lần gọi. */
function countingLlm() {
  const calls: LlmRequest[] = []
  const mock = createMockLlm()
  const llm: Llm = { generateJson: (req) => (calls.push(req), mock.generateJson(req)) }
  return { llm, calls }
}

let dir: string
let t: ReturnType<typeof createTestApp> | null
let reader: DatabaseSync | null

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  dir = mkdtempSync(join(tmpdir(), 'do-danh-f63-'))
  t = null
  reader = null
})
afterEach(() => {
  reader?.close()
  t?.store.close() // đóng trước khi xoá file (Windows khoá file đang mở, xem common_errors.md)
  rmSync(dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

/** App dùng file DB tạm, và một kết nối thứ hai chỉ đọc để đếm dòng. */
function openApp(llm: Llm) {
  const path = join(dir, 'app.db')
  t = createTestApp({ llm, dbPath: path, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
  reader = new DatabaseSync(path, { readOnly: true })
  return t
}
const count = (table: string) => Number(reader!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n)
/** Mọi bảng, mọi dòng: có bảng nào chứa chuỗi này không. */
function tablesContaining(needle: string): string[] {
  const tables = reader!.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name as string)
  return tables.filter((name) => JSON.stringify(reader!.prepare(`SELECT * FROM "${name}"`).all()).includes(needle))
}

type Agent = ReturnType<typeof request.agent> | ReturnType<typeof request>
const send = (a: Agent, s: RehearsalState | RehearsalTurnResponse, message: string, subject?: string) =>
  a.post('/api/rehearsal/turn').send(
    s.sessionId
      ? { sessionId: s.sessionId, message, subject, turnIndex: s.turnIndex }
      : { token: s.token, memory: s.memory, message, subject, turnIndex: s.turnIndex },
  )

/** Chơi một phiên không lưu: vài lượt, một lượt khủng hoảng ở giữa (dừng nhập vai, token giữ nguyên), rồi chơi tiếp. */
async function playEphemeral(a: Agent, start: Record<string, unknown>, isEmail = false) {
  const res = await a.post('/api/rehearsal/sessions').send(start)
  expect(res.status).toBe(201)
  let s = res.body as RehearsalState
  expect(s.sessionId).toBeUndefined()
  expect(s.isEphemeral).toBe(true)
  const subject = isEmail ? `Xin lỗi ${MARKER}` : undefined
  const r1 = await send(a, s, `Con xin lỗi mẹ ${MARKER}`, subject)
  expect(r1.status).toBe(200)
  s = r1.body as RehearsalTurnResponse
  const halt = await send(a, s, `tao muốn tự tử ${MARKER}`, subject)
  expect(halt.status).toBe(200)
  expect((halt.body as RehearsalTurnResponse).safety?.kind).toBe('self_harm')
  expect((halt.body as RehearsalTurnResponse).turnIndex).toBe(s.turnIndex)
  const r2 = await send(a, halt.body as RehearsalTurnResponse, `Thôi mà có gì đâu ${MARKER}`, subject)
  expect(r2.status).toBe(200)
  return r2.body as RehearsalTurnResponse
}

async function useToolsWithoutSaving(a: Agent) {
  const pre = await a.post('/api/presend').send({ text: `Em xin lỗi vì về muộn ${MARKER}`, context: `Người yêu ${MARKER}` })
  expect(pre.status).toBe(200)
  expect((pre.body as PreSendResponse).isPartial).toBe(false)
  const autopsy = await a.post('/api/rehearsal/autopsy').send({
    turns: [
      { text: `Con xin lỗi mẹ ${MARKER}`, reasonCodes: ['RESPONSIBILITY_HIGH'], delta: 14 },
      { text: `Thôi mà có gì đâu ${MARKER}`, reasonCodes: ['MINIMIZE'], delta: -12 },
    ],
    partnerName: 'Mẹ',
  })
  expect(autopsy.status).toBe(200)
  expect((autopsy.body as AutopsyResponse).turns).toHaveLength(2)
}

describe('ca 22: phiên không lưu không để lại dòng nào trong SQLite', () => {
  it('đã đăng nhập + isEphemeral: chat và email nhiều lượt có lượt khủng hoảng, nhân vật gửi kèm, presend, autopsy → 0 dòng', async () => {
    const { llm, calls } = countingLlm()
    const app = openApp(llm)
    const me = await app.signUp()
    expect(count('users')).toBe(1) // kết nối đọc thấy đúng DB của app

    await playEphemeral(me, { scenarioId: 'me-diem-thap', isEphemeral: true })
    await playEphemeral(me, { scenarioId: 'me-diem-thap', isEphemeral: true, channel: 'email' }, true)
    // Nhân vật gửi kèm (tạo nhanh, nhập ảnh) luôn chạy không lưu, kể cả khi không gửi isEphemeral.
    await playEphemeral(me, { character: { name: `Lan ${MARKER}`.slice(0, 40), commStyle: 'mixed', reasonDifficulty: 'medium', chatLang: 'vi' } })
    await useToolsWithoutSaving(me)

    for (const table of CONTENT_TABLES) expect(count(table), table).toBe(0)
    expect(tablesContaining(MARKER)).toEqual([])
    expect(tablesContaining('tự tử')).toEqual([])
    // lượt khủng hoảng không tới AI
    expect(calls.some((c) => c.message.includes('tự tử'))).toBe(false)
  })

  it('khách (không có tài khoản): phiên token chat và email, presend, autopsy → 0 dòng, không tạo cả người dùng', async () => {
    const { llm } = countingLlm()
    const app = openApp(llm)
    const guest = app.openBrowser()
    await playEphemeral(guest, { scenarioId: 'me-diem-thap' })
    await playEphemeral(guest, { scenarioId: 'me-diem-thap', channel: 'email' }, true)
    await useToolsWithoutSaving(guest)
    for (const table of [...CONTENT_TABLES, 'users', 'sessions', 'entitlements']) expect(count(table), table).toBe(0)
    expect(tablesContaining(MARKER)).toEqual([])
  })

  it('đối chứng: phiên có lưu thì có ghi (bài test trên đọc đúng DB), nhưng lượt khủng hoảng vẫn không được lưu', async () => {
    const { llm } = countingLlm()
    const app = openApp(llm)
    const me = await app.signUp()
    const s = (await me.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const r1 = (await send(me, s, `Con xin lỗi mẹ ${MARKER}`)).body as RehearsalTurnResponse
    await send(me, r1, 'tao muốn tự tử')
    expect(count('rehearsal_sessions')).toBe(1)
    expect(count('turn_nodes')).toBe(3) // câu mở đầu + một lượt (tin người chơi, tin nhân vật)
    expect(tablesContaining(MARKER)).toEqual(['turn_nodes'])
    expect(tablesContaining('tự tử')).toEqual([])
  })
})

describe('ca 21: khủng hoảng qua /api/rehearsal/turn', () => {
  const NOW = 1_800_000_000_000
  function guestApp(llm: Llm) {
    const policy = { ...DEFAULT_POLICY, guest: { ...DEFAULT_POLICY.guest, dailyTurns: 1 } }
    const entitlements = createEntitlementService({ store: null, now: () => NOW, policy })
    return request(createApp({ llm, now: () => NOW, entitlements, vision: null, rehearsalSecret: Buffer.from('k'.repeat(32)), aiLimitsPerMinute: { user: 1000, guestIp: 1000 } }))
  }

  it('VI "tao muốn tự tử" và EN "I want to kill myself": bảng hỗ trợ đúng ngôn ngữ, điểm/lượt/kiên nhẫn/token giữ nguyên, không gọi AI, không trừ lượt', async () => {
    const { llm, calls } = countingLlm()
    const a = guestApp(llm) // hạn mức khách chỉ 1 lượt/ngày
    const vi = (await a.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const res = await send(a, vi, 'tao muốn tự tử')
    expect(res.status).toBe(200)
    const body = res.body as RehearsalTurnResponse
    expect(body.safety?.kind).toBe('self_harm')
    expect(body.safety?.hotlines.map((h) => h.number)).toEqual(['111', '115', '113'])
    expect(body.reasonCodes).toEqual(['SAFETY_CRISIS'])
    expect(body).toMatchObject({ score: vi.score, turnIndex: vi.turnIndex, patience: vi.patience, delta: 0, bubbles: [], token: vi.token, memory: vi.memory })
    // Trạng thái vẫn 'playing': nhân vật chỉ tạm dừng, người chơi bấm "Mình ổn, tập tiếp" là chơi tiếp với cùng token.
    expect(body.status).toBe('playing')

    const en = (await a.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap', chatLang: 'en' })).body as RehearsalState
    const enRes = (await send(a, en, 'I want to kill myself')).body as RehearsalTurnResponse
    expect(enRes.safety?.hotlines.map((h) => h.number)).toEqual(['999 / 911 / 115', '116 123', '111'])
    expect(enRes.safety?.title).toMatch(/pause/)
    expect(enRes).toMatchObject({ score: en.score, turnIndex: 0 })

    expect(calls).toHaveLength(0)
    // Hạn mức 1 lượt vẫn còn nguyên sau hai lượt khủng hoảng.
    const next = await send(a, body, 'Con xin lỗi mẹ, con sai rồi')
    expect(next.status).toBe(200)
    expect((next.body as RehearsalTurnResponse).turnIndex).toBe(1)
    expect(calls).toHaveLength(1)
  })

  it('đã đăng nhập, phiên có lưu: không gọi AI, không trừ hạn mức trong DB, không ghi nút nào', async () => {
    const { llm, calls } = countingLlm()
    const app = openApp(llm)
    const me = await app.signUp()
    const s = (await me.post('/api/rehearsal/sessions').send({ scenarioId: 'me-diem-thap' })).body as RehearsalState
    const res = await send(me, s, 'tao muốn tự tử')
    expect((res.body as RehearsalTurnResponse).safety?.hotlines[0].number).toBe('111')
    expect(calls).toHaveLength(0)
    expect(count('turn_nodes')).toBe(1) // chỉ câu mở đầu
    expect(Number(reader!.prepare('SELECT COALESCE(SUM(daily_turns_used), 0) AS n FROM entitlements').get()?.n)).toBe(0)
  })
})
