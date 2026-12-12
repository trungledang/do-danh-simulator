import { afterEach, beforeEach, expect, it } from 'vitest'
import { createTestApp } from '../account/testHelpers'

const TURN = { scenarioId: 'me-diem-thap', score: 30, history: [], message: 'con xin lỗi mẹ' }
let t: ReturnType<typeof createTestApp>

beforeEach(() => {
  t = createTestApp({ aiLimitsPerMinute: { user: 2, guestIp: 3 } })
})
afterEach(() => t.store.close())

it('khách tính chung theo IP, quá thì 429 nói rõ phải chờ bao lâu, hết phút thì chơi tiếp', async () => {
  for (let i = 0; i < 3; i++) expect((await t.openBrowser().post('/api/turn').send(TURN)).status).toBe(200)
  const res = await t.openBrowser().post('/api/hint').send(TURN) // Quân sư cũng tính
  expect(res.status).toBe(429)
  expect(res.body).toEqual({ error: 'Bạn nhắn nhanh quá, chờ 60 giây nhé', retryAfterSeconds: 60 })
  t.clock.now += 60_000
  expect((await t.openBrowser().post('/api/turn').send(TURN)).status).toBe(200)
})

it('tin sai không tốn lượt gọi', async () => {
  for (let i = 0; i < 5; i++) await t.openBrowser().post('/api/turn').send({ ...TURN, message: '' })
  expect((await t.openBrowser().post('/api/turn').send(TURN)).status).toBe(200)
})

it('người đã đăng nhập tính riêng theo tài khoản, không bị khách cùng mạng làm hết lượt', async () => {
  const me = await t.signUp()
  for (let i = 0; i < 4; i++) await t.openBrowser().post('/api/turn').send(TURN)
  expect((await me.post('/api/turn').send(TURN)).status).toBe(200)
  expect((await me.post('/api/turn').send(TURN)).status).toBe(200)
  expect((await me.post('/api/turn').send(TURN)).status).toBe(429)
})
