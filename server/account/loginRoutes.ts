import { Router } from 'express'
import { emailError, normalizeEmail } from '../../shared/account'
import { ACCOUNT, type LoginResponse } from '../../shared/contract'
import { createCodeSender, MAIL_FAILED, toCodeSent } from './codeSender'
import { sendInvalid, sendTooMany, type AccountContext } from './context'
import { verifyPassword } from './password'
import { toMe } from './session'

const WRONG_LOGIN = 'Sai email hoặc mật khẩu'

// Đăng nhập, đăng xuất.
export function createLoginRoutes(ctx: AccountContext): Router {
  const { store, now, sessions, limits } = ctx
  const { checkMailLimit, buildCode, trySendRegistration } = createCodeSender(ctx)
  const router = Router()

  router.post('/login', async (req, res) => {
    const { email: rawEmail, password } = req.body ?? {}
    const badEmail = emailError(rawEmail)
    if (badEmail) return sendInvalid(res, badEmail, 'email')
    if (typeof password !== 'string' || password === '') return sendInvalid(res, 'Nhập mật khẩu', 'password')

    const email = normalizeEmail(rawEmail)
    const accountKey = `${req.ip}|${email}` // kèm IP: người lạ thử sai không khoá được chủ tài khoản
    // Đếm TRƯỚC khi băm: gửi nhiều request cùng lúc cũng không có thêm lượt thử.
    for (const result of [limits.loginByIp.hit(req.ip ?? ''), limits.loginByAccount.hit(accountKey)])
      if (!result.isAllowed) return sendTooMany(res, result.retryAfterSeconds)

    const user = store.findUserByEmail(email)
    const pending = user ? null : store.findLatestRegistration(email)
    // Luôn băm đúng một lần dù email có tồn tại hay không. Quá dài thì chắc chắn sai, khỏi băm chuỗi khổng lồ.
    const storedHash = user?.passwordHash ?? pending?.profile?.passwordHash ?? null
    const isCorrect = await verifyPassword(password.slice(0, ACCOUNT.PASSWORD_MAX + 1), storedHash)
    if (!isCorrect) return void res.status(401).json({ error: WRONG_LOGIN })
    limits.loginByAccount.reset(accountKey)

    if (user) {
      sessions.start(res, user.id)
      return void res.json({ status: 'ok', user: toMe(user) } satisfies LoginResponse)
    }

    // Đúng mật khẩu nhưng chưa xác nhận email: đưa tới bước nhập mã, gửi mã mới nếu mã cũ đã nguội.
    let current = pending!
    if (toCodeSent(current, now()).resendAfterSeconds === 0) {
      if (!checkMailLimit(req, res, email)) return
      const { code, ...codeFields } = buildCode()
      if (!(await trySendRegistration(current, code))) return void res.status(502).json({ error: MAIL_FAILED })
      store.replaceCode(current.id, codeFields)
      current = { ...current, ...codeFields }
    }
    res.json({ status: 'verify', pending: toCodeSent(current, now()) } satisfies LoginResponse)
  })

  router.post('/logout', (req, res) => {
    sessions.end(req, res)
    res.json({ ok: true })
  })

  return router
}
