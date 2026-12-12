import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestApp, PHO_BO } from './testHelpers'

const MINUTE = 60_000
let t: ReturnType<typeof createTestApp>

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  t = createTestApp()
})
afterEach(() => {
  t.store.close()
  vi.restoreAllMocks()
})

const register = () => t.openBrowser().post('/api/auth/register').send(PHO_BO)
const login = (overrides = {}) =>
  t.openBrowser().post('/api/auth/login').send({ email: PHO_BO.email, password: PHO_BO.password, ...overrides })

describe('đăng nhập, đăng xuất', () => {
  it('đúng thì vào (email không phân biệt hoa thường), đăng xuất thì về khách', async () => {
    await t.signUp()
    const browser = t.openBrowser()
    const res = await browser.post('/api/auth/login').send({ email: 'BAN@example.com', password: PHO_BO.password })
    expect(res.body).toMatchObject({ status: 'ok', user: { displayName: 'Phở Bò' } })
    expect((await browser.get('/api/me')).body.user).not.toBeNull()
    await browser.post('/api/auth/logout')
    expect((await browser.get('/api/me')).body.user).toBeNull()
  })

  it('đăng xuất xoá phiên ở server: cookie bị chép lại cũng vô dụng', async () => {
    await t.signUp()
    const browser = t.openBrowser()
    const res = await browser.post('/api/auth/login').send(PHO_BO)
    const cookie = res.headers['set-cookie'][0].split(';')[0]
    await browser.post('/api/auth/logout')
    expect((await t.openBrowser().get('/api/me').set('Cookie', cookie)).body.user).toBeNull()
  })

  it('email lạ và sai mật khẩu nhận cùng một câu trả lời', async () => {
    await t.signUp()
    const wrong = await login({ password: 'sai-roi-123' })
    const unknown = await login({ email: 'la@example.com' })
    expect(wrong.status).toBe(401)
    expect([unknown.status, unknown.body]).toEqual([wrong.status, wrong.body])
  })

  it('sai 5 lần thì lần 6 bị khoá dù đúng mật khẩu, 15 phút sau mở lại', async () => {
    await t.signUp()
    for (let i = 0; i < 5; i++) expect((await login({ password: 'sai-roi-123' })).status).toBe(401)
    const locked = await login()
    expect(locked.status).toBe(429)
    expect(locked.body.error).toContain('15 phút')
    t.clock.now += 15 * MINUTE
    expect((await login()).status).toBe(200)
  })

  it('gửi 20 lần thử cùng lúc cũng chỉ được 5 lần', async () => {
    await t.signUp()
    const all = await Promise.all(Array.from({ length: 20 }, () => login({ password: 'sai-roi-123' })))
    expect(all.filter((r) => r.status === 401)).toHaveLength(5)
  })

  it('đúng mật khẩu nhưng chưa xác nhận email: đưa tới bước nhập mã, chưa cho vào', async () => {
    const { pendingId } = (await register()).body
    const soon = await login()
    expect(soon.body).toMatchObject({ status: 'verify', pending: { pendingId, resendAfterSeconds: 60 } })
    expect(soon.headers['set-cookie']).toBeUndefined()
    expect(t.inbox).toHaveLength(1) // mã vừa gửi còn mới, không gửi thêm

    t.clock.now += 20 * MINUTE
    await login()
    expect(t.inbox).toHaveLength(2) // mã cũ hết hạn: gửi mã mới
    const ok = await t.openBrowser().post('/api/auth/verify').send({ pendingId, code: t.readLastCode() })
    expect(ok.status).toBe(200)
    expect((await login({ password: 'sai-roi-123' })).status).toBe(401)
  })

  it('phiên hết hạn sau 30 ngày', async () => {
    const browser = await t.signUp()
    t.clock.now += 30 * 24 * 60 * MINUTE
    expect((await browser.get('/api/me')).body.user).toBeNull()
  })
})
