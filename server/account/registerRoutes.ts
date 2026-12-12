import { Router } from 'express'
import { codeError, displayNameError, emailError, isAvatar, normalizeEmail, passwordError } from '../../shared/account'
import { checkCode } from './codes'
import { createCodeSender, MAIL_FAILED, toCodeSent } from './codeSender'
import { sendInvalid, sendTooMany, type AccountContext } from './context'
import { hashPassword } from './password'
import { toMe } from './session'

// Đăng ký: gửi mã, nhập đúng mã mới tạo tài khoản. /resend dùng chung cho cả quên mật khẩu.
export function createRegisterRoutes(ctx: AccountContext): Router {
  const { store, now, sessions } = ctx
  const { checkMailLimit, buildCode, trySendRegistration, sendResetInBackground } = createCodeSender(ctx)
  const router = Router()

  router.post('/register', async (req, res) => {
    const { email: rawEmail, password, displayName, avatar } = req.body ?? {}
    const nameError = displayNameError(displayName)
    if (nameError) return sendInvalid(res, nameError, 'displayName')
    if (!isAvatar(avatar)) return sendInvalid(res, 'Chọn một avatar trong danh sách', 'avatar')
    const badEmail = emailError(rawEmail)
    if (badEmail) return sendInvalid(res, badEmail, 'email')
    const badPassword = passwordError(password)
    if (badPassword) return sendInvalid(res, badPassword, 'password')

    const email = normalizeEmail(rawEmail)
    if (!checkMailLimit(req, res, email)) return
    const passwordHash = await hashPassword(password)
    const hasAccount = store.findUserByEmail(email) !== null
    const { code, ...codeFields } = buildCode()
    const pending = store.createPendingCode({
      kind: 'register',
      email,
      ...codeFields,
      profile: hasAccount ? null : { displayName: displayName.trim(), avatar, passwordHash },
      userId: null,
    })
    if (!(await trySendRegistration(pending, code))) {
      store.deletePendingCode(pending.id)
      return void res.status(502).json({ error: MAIL_FAILED })
    }
    res.json(toCodeSent(pending, now()))
  })

  router.post('/verify', (req, res) => {
    const { pendingId, code } = req.body ?? {}
    const badCode = codeError(code)
    if (badCode) return sendInvalid(res, badCode, 'code')
    const result = checkCode(store, 'register', pendingId, code, now())
    if (!result.ok) return void res.status(400).json(result.error)

    const { email, profile } = result.pending
    const user = store.createUser({ email, ...profile! }, now())
    if (!user) return void res.status(409).json({ error: 'Email này đã có tài khoản, đăng nhập nhé' })
    store.deleteRegistrations(email)
    sessions.start(res, user.id)
    res.json({ user: toMe(user) })
  })

  router.post('/resend', async (req, res) => {
    const { pendingId } = req.body ?? {}
    const pending = typeof pendingId === 'string' ? store.findPendingCode(pendingId) : null
    if (!pending) return void res.status(404).json({ error: 'Yêu cầu này đã quá cũ, làm lại từ đầu nhé' })
    const { resendAfterSeconds } = toCodeSent(pending, now())
    if (resendAfterSeconds > 0) return sendTooMany(res, resendAfterSeconds)
    if (!checkMailLimit(req, res, pending.email)) return

    const { code, ...codeFields } = buildCode()
    if (pending.kind === 'reset') {
      store.replaceCode(pending.id, codeFields)
      sendResetInBackground(pending, code)
    } else {
      if (!(await trySendRegistration(pending, code))) return void res.status(502).json({ error: MAIL_FAILED })
      store.replaceCode(pending.id, codeFields)
    }
    res.json(toCodeSent({ ...pending, ...codeFields }, now()))
  })

  return router
}
