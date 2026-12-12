import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../shared/settings'
import { createTestApp, PHO_BO } from './testHelpers'

let t: ReturnType<typeof createTestApp>
beforeEach(() => {
  t = createTestApp()
})
afterEach(() => t.store.close())

const loginWith = (password: string) => {
  const browser = t.openBrowser()
  return browser
    .post('/api/auth/login')
    .send({ email: PHO_BO.email, password })
    .then((res) => ({ browser, res }))
}

it('khách gọi route cần đăng nhập đều nhận 401', async () => {
  const guest = t.openBrowser()
  const all = await Promise.all([
    guest.patch('/api/me').send({ displayName: 'x', avatar: '🍜' }),
    guest.post('/api/me/password').send({ currentPassword: 'x', password: 'mat-khau-moi' }),
    guest.delete('/api/me').send({ currentPassword: 'x' }),
    guest.get('/api/me/settings'),
    guest.put('/api/me/settings').send(DEFAULT_SETTINGS),
  ])
  expect(all.map((r) => r.status)).toEqual([401, 401, 401, 401, 401])
})

describe('hồ sơ', () => {
  it('đổi tên và avatar, chỉ của mình', async () => {
    const me = await t.signUp()
    const other = await t.signUp({ email: 'khac@example.com', displayName: 'Bún Chả' })
    const res = await me.patch('/api/me').send({ displayName: ' Mèo Lười ', avatar: '🐱', email: 'hack@example.com' })
    expect(res.body.user).toEqual({ displayName: 'Mèo Lười', avatar: '🐱', email: PHO_BO.email, hasGoogle: false })
    expect((await other.get('/api/me')).body.user.displayName).toBe('Bún Chả')
  })

  it('tên hoặc avatar sai thì 400 và giữ nguyên', async () => {
    const me = await t.signUp()
    expect((await me.patch('/api/me').send({ displayName: 'a'.repeat(21), avatar: '🐱' })).body.field).toBe('displayName')
    expect((await me.patch('/api/me').send({ displayName: 'ok', avatar: 'x' })).body.field).toBe('avatar')
    expect((await me.get('/api/me')).body.user.displayName).toBe('Phở Bò')
  })
})

describe('đổi mật khẩu', () => {
  it('cần mật khẩu cũ; đổi xong thiết bị khác bị đăng xuất, thiết bị này thì không', async () => {
    const me = await t.signUp()
    const { browser: otherDevice } = await loginWith(PHO_BO.password)
    const wrong = await me.post('/api/me/password').send({ currentPassword: 'sai-roi-123', password: 'mat-khau-moi' })
    expect(wrong.body).toMatchObject({ field: 'currentPassword' })
    expect((await otherDevice.get('/api/me')).body.user).not.toBeNull()

    const ok = await me
      .post('/api/me/password')
      .send({ currentPassword: PHO_BO.password, password: 'mat-khau-moi' })
    expect(ok.status).toBe(200)
    expect((await me.get('/api/me')).body.user).not.toBeNull()
    expect((await otherDevice.get('/api/me')).body.user).toBeNull()
    expect((await loginWith('mat-khau-moi')).res.status).toBe(200)
  })

  it('mượn máy rồi dò mật khẩu cũ cũng bị khoá sau 5 lần', async () => {
    const me = await t.signUp()
    const guess = () => me.delete('/api/me').send({ currentPassword: 'sai-roi-123' })
    for (let i = 0; i < 5; i++) expect((await guess()).status).toBe(400)
    expect((await guess()).status).toBe(429)
  })
})

it('xoá tài khoản: cần mật khẩu, xoá xong không đăng nhập lại được và email dùng lại được', async () => {
  const me = await t.signUp()
  expect((await me.delete('/api/me').send({})).status).toBe(400)
  expect((await me.delete('/api/me').send({ currentPassword: PHO_BO.password })).status).toBe(200)
  expect((await me.get('/api/me')).body.user).toBeNull()
  expect((await loginWith(PHO_BO.password)).res.status).toBe(401)
  const again = await t.signUp({ displayName: 'Làm lại' })
  expect((await again.get('/api/me')).body.user.displayName).toBe('Làm lại')
})

it('cài đặt: chưa lưu là null, lưu thì sửa dữ liệu sai, theo người sang máy khác', async () => {
  const me = await t.signUp()
  expect((await me.get('/api/me/settings')).body).toEqual({ settings: null })
  await me.put('/api/me/settings').send({ ...DEFAULT_SETTINGS, volume: 999, textSize: 'large' })
  const { browser } = await loginWith(PHO_BO.password)
  expect((await browser.get('/api/me/settings')).body.settings).toEqual({
    ...DEFAULT_SETTINGS,
    volume: 100,
    textSize: 'large',
  })
})
