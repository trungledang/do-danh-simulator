import { randomBytes, randomInt } from 'node:crypto'
import { Router } from 'express'
import { displayNameError, normalizeEmail } from '../../shared/account'
import { ACCOUNT, AVATARS, type ApiError } from '../../shared/contract'
import { sendInvalid, sendTooMany, type AccountContext } from './context'
import type { GoogleProfile, GoogleVerifier } from './googleVerifier'
import { hashPassword } from './password'
import { toMe } from './session'

const MAX_CREDENTIAL_LENGTH = 5000

/** Tên Google thành tên hiển thị hợp lệ: bỏ ký tự lạ, cắt ngắn mà không cắt đôi emoji */
export function toDisplayName(googleName: string): string {
  const clean = googleName.replace(/\p{Cc}|\p{Cf}/gu, '').trim()
  let name = ''
  for (const char of clean) if ((name + char).length <= ACCOUNT.NAME_MAX) name += char
  name = name.trim()
  return displayNameError(name) ? 'Người chơi' : name
}

// Đăng nhập bằng Google: trình duyệt lấy token từ Google, server kiểm tra rồi tạo phiên như thường.
export function createGoogleRoutes(ctx: AccountContext, google: GoogleVerifier): Router {
  const { store, now, sessions, limits } = ctx
  const router = Router()

  async function findOrCreateUser(profile: GoogleProfile) {
    const known = store.findUserByGoogleSub(profile.sub)
    if (known) return known
    if (!profile.isEmailOwner) return null

    const email = normalizeEmail(profile.email)
    const sameEmail = store.findUserByEmail(email)
    if (sameEmail) return store.linkGoogle(sameEmail.id, profile.sub) ? sameEmail : null

    const user = store.createUser(
      {
        email,
        displayName: toDisplayName(profile.name),
        avatar: AVATARS[randomInt(AVATARS.length)],
        // Mật khẩu ngẫu nhiên không ai biết. Muốn có mật khẩu thì dùng "Quên mật khẩu?"
        passwordHash: await hashPassword(randomBytes(32).toString('base64')),
        googleSub: profile.sub,
      },
      now(),
    )
    if (user) store.deleteRegistrations(email)
    return user ?? store.findUserByGoogleSub(profile.sub) // bấm hai lần liền: lần kia vừa tạo xong
  }

  router.post('/google', async (req, res) => {
    const credential: unknown = req.body?.credential
    if (typeof credential !== 'string' || credential === '' || credential.length > MAX_CREDENTIAL_LENGTH)
      return sendInvalid(res, 'Thiếu thông tin từ Google')
    const limit = limits.loginByIp.hit(req.ip ?? '')
    if (!limit.isAllowed) return sendTooMany(res, limit.retryAfterSeconds)

    const profile = await google.verify(credential)
    if (!profile) {
      const body: ApiError = { error: 'Google chưa xác nhận được bạn, bấm nút Google lần nữa nhé' }
      return void res.status(401).json(body)
    }
    const user = await findOrCreateUser(profile)
    if (!user) {
      const body: ApiError = { error: 'Tài khoản Google này không dùng được ở đây, hãy đăng nhập bằng email và mật khẩu' }
      return void res.status(409).json(body)
    }
    sessions.start(res, user.id)
    res.json({ user: toMe(user) })
  })

  return router
}
