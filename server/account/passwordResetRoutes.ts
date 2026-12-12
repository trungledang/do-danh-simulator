import { Router } from 'express'
import { codeError, emailError, normalizeEmail, passwordError } from '../../shared/account'
import { checkCode } from './codes'
import { createCodeSender, toCodeSent } from './codeSender'
import { sendInvalid, type AccountContext } from './context'
import { hashPassword } from './password'
import { toMe } from './session'

// Quên mật khẩu: gửi mã, nhập đúng mã thì đặt được mật khẩu mới.
export function createPasswordResetRoutes(ctx: AccountContext): Router {
  const { store, now, sessions } = ctx
  const { checkMailLimit, buildCode, sendResetInBackground } = createCodeSender(ctx)
  const router = Router()

  router.post('/forgot', (req, res) => {
    const { email: rawEmail } = req.body ?? {}
    const badEmail = emailError(rawEmail)
    if (badEmail) return sendInvalid(res, badEmail, 'email')
    const email = normalizeEmail(rawEmail)
    if (!checkMailLimit(req, res, email)) return

    const { code, ...codeFields } = buildCode()
    const userId = store.findUserByEmail(email)?.id ?? null
    const pending = store.createPendingCode({ kind: 'reset', email, ...codeFields, profile: null, userId })
    sendResetInBackground(pending, code)
    res.json(toCodeSent(pending, now()))
  })

  router.post('/reset', async (req, res) => {
    const { pendingId, code, password } = req.body ?? {}
    const badCode = codeError(code)
    if (badCode) return sendInvalid(res, badCode, 'code')
    const badPassword = passwordError(password)
    if (badPassword) return sendInvalid(res, badPassword, 'password')
    const result = checkCode(store, 'reset', pendingId, code, now())
    if (!result.ok) return void res.status(400).json(result.error)

    const userId = result.pending.userId!
    store.setPasswordHash(userId, await hashPassword(password))
    store.deleteUserSessions(userId) // ai đang giữ phiên cũ cũng bị đăng xuất
    const user = store.findUserById(userId)
    if (!user) return void res.status(404).json({ error: 'Tài khoản không còn tồn tại' })
    sessions.start(res, userId)
    res.json({ user: toMe(user) })
  })

  return router
}
