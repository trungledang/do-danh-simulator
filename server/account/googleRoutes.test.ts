import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toDisplayName } from './googleRoutes'
import { createGoogleVerifier, toGoogleProfile, type GoogleProfile } from './googleVerifier'
import { createTestApp, PHO_BO } from './testHelpers'

const GMAIL: GoogleProfile = { sub: 'g-1', email: 'Ban@gmail.com', name: 'Trần Phở', isEmailOwner: true }
let profiles: Record<string, GoogleProfile>
let t: ReturnType<typeof createTestApp>

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  profiles = { 'token-1': GMAIL }
  t = createTestApp({ google: { clientId: 'client-1', verify: async (token) => profiles[token] ?? null } })
})
afterEach(() => {
  t.store.close()
  vi.restoreAllMocks()
})

const loginGoogle = (credential: unknown = 'token-1', browser = t.openBrowser()) =>
  browser.post('/api/auth/google').send({ credential })

describe('đăng nhập Google', () => {
  it('/api/me báo mã công khai; chưa cấu hình thì không có và route là 404', async () => {
    expect((await t.openBrowser().get('/api/me')).body).toEqual({ user: null, accountsEnabled: true, googleClientId: 'client-1' })
    const off = createTestApp()
    expect((await off.openBrowser().get('/api/me')).body).not.toHaveProperty('googleClientId')
    expect((await off.openBrowser().post('/api/auth/google').send({ credential: 'token-1' })).status).toBe(404)
    off.store.close()
  })

  it('lần đầu: tạo tài khoản và vào luôn, không cần mã email', async () => {
    const browser = t.openBrowser()
    const res = await loginGoogle('token-1', browser)
    expect(res.body.user).toMatchObject({ displayName: 'Trần Phở', email: 'ban@gmail.com' })
    expect((await browser.get('/api/me')).body.user).toEqual(res.body.user)
    expect(t.inbox).toHaveLength(0)
  })

  it('lần sau vào đúng tài khoản cũ, kể cả khi đã đổi email bên Google', async () => {
    await loginGoogle()
    const { id } = t.store.findUserByEmail('ban@gmail.com')!
    profiles['token-2'] = { ...GMAIL, email: 'moi@congty.example', isEmailOwner: false }
    expect((await loginGoogle('token-2')).body.user.email).toBe('ban@gmail.com')
    expect(t.store.findUserByGoogleSub('g-1')!.id).toBe(id)
  })

  it('token giả hoặc thiếu: không cho vào', async () => {
    const fake = await loginGoogle('token-gia')
    expect(fake.status).toBe(401)
    expect(fake.headers['set-cookie']).toBeUndefined()
    for (const bad of [null, '', { $ne: '' }, 'x'.repeat(5001)]) expect((await loginGoogle(bad)).status).toBe(400)
  })

  it('email trùng tài khoản có sẵn và Google bảo đảm chủ email: nối vào, mật khẩu cũ vẫn dùng được', async () => {
    await t.signUp({ email: 'ban@gmail.com' })
    expect((await loginGoogle()).body.user.displayName).toBe('Phở Bò')
    expect(t.store.findUserByEmail('ban@gmail.com')!.googleSub).toBe('g-1')
    const login = await t.openBrowser().post('/api/auth/login').send({ email: 'ban@gmail.com', password: PHO_BO.password })
    expect(login.status).toBe(200)
  })

  it('Google không bảo đảm chủ email: không chiếm được tài khoản có sẵn, không giữ chỗ email của người khác', async () => {
    await t.signUp()
    profiles['token-x'] = { sub: 'g-x', email: PHO_BO.email, name: 'Kẻ xấu', isEmailOwner: false }
    const res = await loginGoogle('token-x')
    expect(res.status).toBe(409)
    expect(res.headers['set-cookie']).toBeUndefined()
    profiles['token-y'] = { sub: 'g-y', email: 'chua-co@example.com', name: 'Kẻ xấu', isEmailOwner: false }
    expect((await loginGoogle('token-y')).status).toBe(409)
    expect(t.store.findUserByEmail('chua-co@example.com')).toBeNull()
  })

  it('tài khoản đã nối với Google khác thì không bị nối đè', async () => {
    await loginGoogle()
    profiles['token-3'] = { ...GMAIL, sub: 'g-khac' }
    expect((await loginGoogle('token-3')).status).toBe(409)
    expect(t.store.findUserByGoogleSub('g-khac')).toBeNull()
  })

  it('chỉ có Google: đổi mật khẩu và xoá tài khoản bằng cách xác nhận qua Google', async () => {
    const browser = t.openBrowser()
    expect((await loginGoogle('token-1', browser)).body.user.hasGoogle).toBe(true)
    const change = await browser.post('/api/me/password').send({ googleCredential: 'token-1', password: 'mat-khau-moi' })
    expect(change.status).toBe(200)
    const login = await t.openBrowser().post('/api/auth/login').send({ email: 'ban@gmail.com', password: 'mat-khau-moi' })
    expect(login.body.status).toBe('ok')
    expect((await browser.delete('/api/me').send({ googleCredential: 'token-1' })).status).toBe(200)
    expect(t.store.findUserByEmail('ban@gmail.com')).toBeNull()
  })

  it('Google của người khác, token giả, hoặc tài khoản chưa nối Google: không xác nhận được', async () => {
    const browser = t.openBrowser()
    await loginGoogle('token-1', browser)
    profiles['token-x'] = { sub: 'g-x', email: 'x@gmail.com', name: 'X', isEmailOwner: true }
    for (const googleCredential of ['token-x', 'token-gia', '', null])
      expect((await browser.delete('/api/me').send({ googleCredential })).status).toBe(400)
    const passwordOnly = await t.signUp()
    expect((await passwordOnly.delete('/api/me').send({ googleCredential: 'token-x' })).status).toBe(400)
    expect(t.store.findUserByEmail('ban@gmail.com')).not.toBeNull()
    expect(t.store.findUserByEmail(PHO_BO.email)).not.toBeNull()
  })

  it('bấm hai lần liền: chỉ tạo một tài khoản, cả hai đều vào được', async () => {
    const [a, b] = await Promise.all([loginGoogle(), loginGoogle()])
    expect([a.status, b.status]).toEqual([200, 200])
  })

  it('người chỉ dùng Google đặt được mật khẩu qua "Quên mật khẩu?"', async () => {
    await loginGoogle()
    const sent = await t.openBrowser().post('/api/auth/forgot').send({ email: 'ban@gmail.com' })
    await t
      .openBrowser()
      .post('/api/auth/reset')
      .send({ pendingId: sent.body.pendingId, code: t.readLastCode(), password: 'mat-khau-moi' })
    const login = await t.openBrowser().post('/api/auth/login').send({ email: 'ban@gmail.com', password: 'mat-khau-moi' })
    expect(login.body.status).toBe('ok')
  })
})

describe('kiểm tra token', () => {
  it('token rác bị từ chối, không ghi nội dung ra log', async () => {
    expect(await createGoogleVerifier('client-1').verify('khong.phai.token')).toBeNull()
    expect(vi.mocked(console.error).mock.calls.flat().join()).not.toContain('khong.phai')
  })

  it.each([
    [{ email: 'a@gmail.com', email_verified: true }, true],
    [{ email: 'a@truong.example', email_verified: true, hd: 'truong.example' }, true],
    [{ email: 'a@truong.example', email_verified: true }, false],
    [{ email: 'a@gmail.com.evil.example', email_verified: true }, false],
    [{ email: 'a@truong.example', email_verified: false, hd: 'truong.example' }, false],
  ])('%j → chủ email: %s', (claims, expected) => {
    expect(toGoogleProfile({ sub: 'g', ...claims })?.isEmailOwner).toBe(expected)
  })

  it('tên Google dài, trống hoặc có ký tự lạ vẫn ra tên hợp lệ', () => {
    expect(toDisplayName('Nguyễn Phước Bảo Hoàng Long Vương').length).toBeLessThanOrEqual(20)
    expect(toDisplayName(' \u200b ')).toBe('Người chơi')
    expect(toDisplayName('a'.repeat(19) + '🍜')).toBe('a'.repeat(19)) // không cắt đôi emoji
  })
})
