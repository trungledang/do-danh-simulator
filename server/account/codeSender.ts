import type { Request, Response } from 'express'
import { ACCOUNT, type CodeSentResponse } from '../../shared/contract'
import type { PendingCode } from '../store'
import { generateCode, hashCode } from './codes'
import { sendTooMany, type AccountContext } from './context'
import { buildExistingAccountMail, buildRegisterMail, buildResetMail } from './mailer'

export const MAIL_FAILED = 'Chưa gửi được email. Kiểm tra lại địa chỉ, hoặc chơi với tư cách khách trước nhé'

export const toCodeSent = (p: PendingCode, now: number): CodeSentResponse => ({
  pendingId: p.id,
  email: p.email,
  resendAfterSeconds: Math.max(0, Math.ceil((p.sentAt + ACCOUNT.RESEND_AFTER_MS - now) / 1000)),
})

// Chỉ lấy mã lỗi (EAUTH, ETIMEDOUT…): nội dung lỗi SMTP thường kèm địa chỉ người nhận, không được vào log.
const describeMailError = (err: unknown) => (err as { code?: string })?.code ?? 'không rõ'

// Tạo và gửi mã 6 số, dùng chung cho đăng ký, đăng nhập và quên mật khẩu.
// Nguyên tắc: response và thời gian phản hồi không được cho biết email nào đã có tài khoản.
export function createCodeSender({ mailer, now, limits }: AccountContext) {
  /** false = đã tự trả 429 */
  function checkMailLimit(req: Request, res: Response, email: string): boolean {
    for (const result of [limits.mailByIp.hit(req.ip ?? ''), limits.mailByAddress.hit(email)]) {
      if (!result.isAllowed) {
        sendTooMany(res, result.retryAfterSeconds)
        return false
      }
    }
    return true
  }

  const buildCode = () => {
    const code = generateCode()
    const sentAt = now()
    return { code, codeHash: hashCode(code), sentAt, expiresAt: sentAt + ACCOUNT.CODE_TTL_MS }
  }

  /** Gửi mã đăng ký. Email đã có tài khoản thì gửi lời nhắc đăng nhập thay cho mã. */
  async function trySendRegistration(pending: PendingCode, code: string): Promise<boolean> {
    const mail = pending.profile ? buildRegisterMail(pending.email, code) : buildExistingAccountMail(pending.email)
    try {
      await mailer.send(mail)
      return true
    } catch (err) {
      console.error('[mail] gửi lỗi:', describeMailError(err))
      return false
    }
  }

  // Không chờ và không báo lỗi gửi: nếu chờ, email lạ sẽ trả lời nhanh hơn và lộ ra là chưa có tài khoản.
  function sendResetInBackground(pending: PendingCode, code: string) {
    if (!pending.userId) return
    mailer
      .send(buildResetMail(pending.email, code))
      .catch((err: unknown) => console.error('[mail] gửi lỗi:', describeMailError(err)))
  }

  return { checkMailLimit, buildCode, trySendRegistration, sendResetInBackground }
}
