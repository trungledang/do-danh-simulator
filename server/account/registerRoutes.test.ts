import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { verifyPassword } from './password'
import { createTestApp, PHO_BO, wrongCodeFor } from './testHelpers'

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

const register = (overrides = {}) => t.openBrowser().post('/api/auth/register').send({ ...PHO_BO, ...overrides })

describe('đăng ký và xác nhận email', () => {
  it('nhập đúng mã mới có tài khoản, và vào game luôn', async () => {
    const browser = t.openBrowser()
    const sent = await browser.post('/api/auth/register').send({ ...PHO_BO, email: ' Ban@Example.com ' })
    expect(sent.status).toBe(200)
    expect(sent.body).toEqual({ pendingId: expect.any(String), email: 'ban@example.com', resendAfterSeconds: 60 })
    expect(t.store.findUserByEmail(PHO_BO.email)).toBeNull()
    expect((await browser.get('/api/me')).body.user).toBeNull()

    const res = await browser.post('/api/auth/verify').send({ pendingId: sent.body.pendingId, code: t.readLastCode() })
    expect(res.body).toEqual({ user: { displayName: 'Phở Bò', avatar: '🍜', email: 'ban@example.com', hasGoogle: false } })
    expect((await browser.get('/api/me')).body.user.displayName).toBe('Phở Bò')
  })

  it('cookie phiên: HttpOnly, SameSite=Lax, Secure ở production; DB không giữ token gốc', async () => {
    const prod = createTestApp({ isSecure: true })
    const sent = await prod.openBrowser().post('/api/auth/register').send(PHO_BO)
    const res = await prod
      .openBrowser()
      .post('/api/auth/verify')
      .send({ pendingId: sent.body.pendingId, code: prod.readLastCode() })
    const cookie = res.headers['set-cookie'][0]
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Lax/)
    expect(cookie).toMatch(/Secure/)
    const token = /sid=([^;]+)/.exec(cookie)![1]
    expect(prod.store.findSessionUser(token, prod.clock.now)).toBeNull()
    prod.store.close()
  })

  it.each([
    ['email', { email: 'ban@' }],
    ['password', { password: '1234567' }],
    ['displayName', { displayName: '  ' }],
    ['avatar', { avatar: '<img src=x>' }],
    ['email', { email: { $ne: '' } }],
  ])('400 chỉ đúng ô %s khi sai %j, không gửi email', async (field, bad) => {
    const res = await register(bad)
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: expect.any(String), field })
    expect(t.inbox).toHaveLength(0)
  })

  it('response không bao giờ chứa mã hay chuỗi băm', async () => {
    const res = await register()
    expect(res.text).not.toContain(t.readLastCode())
    expect(res.text).not.toMatch(/scrypt|hash/i)
  })

  it('mã sai báo số lần còn lại; sai 5 lần thì mã đúng cũng không dùng được', async () => {
    const { pendingId } = (await register()).body
    const code = t.readLastCode()
    const verify = (c: string) => t.openBrowser().post('/api/auth/verify').send({ pendingId, code: c })
    const first = await verify(wrongCodeFor(code))
    expect(first.status).toBe(400)
    expect(first.body).toEqual({ error: 'Mã chưa đúng, còn 4 lần thử', field: 'code' })
    for (let i = 0; i < 4; i++) await verify(wrongCodeFor(code))
    expect((await verify(code)).status).toBe(400)
    expect(t.store.findUserByEmail(PHO_BO.email)).toBeNull()
  })

  it('mã hết hạn sau 10 phút, và chỉ dùng được một lần', async () => {
    const { pendingId } = (await register()).body
    const code = t.readLastCode()
    t.clock.now += 10 * MINUTE
    const late = await t.openBrowser().post('/api/auth/verify').send({ pendingId, code })
    expect(late.status).toBe(400)
    expect(late.body.error).toMatch(/hết hạn/)

    await t.openBrowser().post('/api/auth/resend').send({ pendingId })
    const fresh = { pendingId, code: t.readLastCode() }
    expect((await t.openBrowser().post('/api/auth/verify').send(fresh)).status).toBe(200)
    expect((await t.openBrowser().post('/api/auth/verify').send(fresh)).status).toBe(400)
  })

  it('gửi lại: phải chờ 60 giây, mã cũ hết tác dụng', async () => {
    const { pendingId } = (await register()).body
    const oldCode = t.readLastCode()
    const early = await t.openBrowser().post('/api/auth/resend').send({ pendingId })
    expect(early.status).toBe(429)
    expect(early.body.retryAfterSeconds).toBe(60)

    t.clock.now += MINUTE
    const again = await t.openBrowser().post('/api/auth/resend').send({ pendingId })
    expect(again.body).toMatchObject({ pendingId, resendAfterSeconds: 60 })
    expect(t.inbox).toHaveLength(2)
    if (t.readLastCode() !== oldCode)
      expect((await t.openBrowser().post('/api/auth/verify').send({ pendingId, code: oldCode })).status).toBe(400)
  })

  it('email đã có tài khoản: response y hệt email mới, email nhắc đăng nhập và không có mã', async () => {
    await t.signUp()
    const res = await register({ displayName: 'Kẻ dò' })
    expect(res.status).toBe(200)
    expect(Object.keys(res.body).sort()).toEqual(['email', 'pendingId', 'resendAfterSeconds'])
    expect(t.inbox.at(-1)!.text).toContain('đã có tài khoản')
    expect(t.inbox.at(-1)!.text).not.toMatch(/\d{6}/)
    expect(t.store.findUserByEmail(PHO_BO.email)!.displayName).toBe('Phở Bò')
  })

  it('người lạ đăng ký trước bằng email của bạn: không chiếm được tài khoản', async () => {
    const attacker = await register({ password: 'ke-xau-123', displayName: 'Kẻ xấu' })
    const mine = await register()
    const code = t.readLastCode() // mã trong email của tôi ứng với lần đăng ký của tôi
    const stolen = await t.openBrowser().post('/api/auth/verify').send({ pendingId: attacker.body.pendingId, code })
    expect(stolen.status).toBe(400)
    const ok = await t.openBrowser().post('/api/auth/verify').send({ pendingId: mine.body.pendingId, code })
    expect(ok.body.user.displayName).toBe('Phở Bò')
    const { passwordHash } = t.store.findUserByEmail(PHO_BO.email)!
    expect(await verifyPassword('ke-xau-123', passwordHash)).toBe(false)
  })

  it('không gửi được email thì 502, nói rõ cách làm tiếp', async () => {
    t.mail.isBroken = true
    const res = await register()
    expect(res.status).toBe(502)
    expect(res.body.error).toMatch(/khách/)
    const log = vi.mocked(console.error).mock.calls.flat().join(' ')
    expect(log).toContain('EENVELOPE')
    expect(log).not.toContain(PHO_BO.email) // không để email lọt vào log
  })

  it('tối đa 5 email mỗi giờ cho một địa chỉ', async () => {
    for (let i = 0; i < 5; i++) expect((await register()).status).toBe(200)
    expect((await register()).status).toBe(429)
    expect(t.inbox).toHaveLength(5)
    expect((await register({ email: 'khac@example.com' })).status).toBe(200)
  })
})
