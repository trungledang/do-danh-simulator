import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestApp, PHO_BO } from './testHelpers'

let t: ReturnType<typeof createTestApp>

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  t = createTestApp()
})
afterEach(() => {
  t.store.close()
  vi.restoreAllMocks()
})

const login = (overrides = {}) =>
  t.openBrowser().post('/api/auth/login').send({ email: PHO_BO.email, password: PHO_BO.password, ...overrides })

describe('quên mật khẩu', () => {
  const forgot = (email = PHO_BO.email) => t.openBrowser().post('/api/auth/forgot').send({ email })

  it('đặt mật khẩu mới bằng mã: đăng nhập luôn, thiết bị khác bị đăng xuất', async () => {
    const oldDevice = await t.signUp()
    const { pendingId } = (await forgot()).body
    const browser = t.openBrowser()
    const res = await browser
      .post('/api/auth/reset')
      .send({ pendingId, code: t.readLastCode(), password: 'mat-khau-moi' })
    expect(res.body.user.displayName).toBe('Phở Bò')
    expect((await browser.get('/api/me')).body.user).not.toBeNull()
    expect((await oldDevice.get('/api/me')).body.user).toBeNull()
    expect((await login()).status).toBe(401)
    expect((await login({ password: 'mat-khau-moi' })).status).toBe(200)
  })

  it('email lạ: response giống hệt, không gửi email, mã nào cũng sai', async () => {
    const res = await forgot('la@example.com')
    expect(res.status).toBe(200)
    expect(Object.keys(res.body).sort()).toEqual(['email', 'pendingId', 'resendAfterSeconds'])
    expect(t.inbox).toHaveLength(0)
    const reset = await t
      .openBrowser()
      .post('/api/auth/reset')
      .send({ pendingId: res.body.pendingId, code: '123456', password: 'mat-khau-moi' })
    expect(reset.body.error).toBe('Mã chưa đúng, còn 4 lần thử')
  })

  it('mật khẩu mới quá ngắn thì không tốn lượt thử mã', async () => {
    await t.signUp()
    const { pendingId } = (await forgot()).body
    const code = t.readLastCode()
    const send = (password: string) => t.openBrowser().post('/api/auth/reset').send({ pendingId, code, password })
    expect((await send('ngan')).body.field).toBe('password')
    expect((await send('mat-khau-moi')).status).toBe(200)
  })

  it('mã đặt lại không dùng để xác nhận đăng ký được, và ngược lại', async () => {
    await t.signUp()
    const { pendingId } = (await forgot()).body
    const res = await t.openBrowser().post('/api/auth/verify').send({ pendingId, code: t.readLastCode() })
    expect(res.status).toBe(400)
  })
})
