import { appendFileSync } from 'node:fs'
import nodemailer from 'nodemailer'

// Mọi email đi qua interface này (giống Llm), để test dùng hộp thư giả, không gửi thật.
export interface Mail {
  to: string
  subject: string
  text: string
}

export interface Mailer {
  send(mail: Mail): Promise<void>
}

const GAME_NAME = 'Dỗ Dành Simulator'

// Không đưa tên hiển thị vào email: kẻ xấu có thể đặt tên thành link rồi mượn game gửi cho người khác.
export const buildRegisterMail = (to: string, code: string): Mail => ({
  to,
  subject: `${code} là mã xác nhận ${GAME_NAME}`,
  text: `Mã xác nhận của bạn: ${code}\n\nMã dùng được trong 10 phút. Nếu bạn không đăng ký ${GAME_NAME}, hãy bỏ qua email này.`,
})

export const buildResetMail = (to: string, code: string): Mail => ({
  to,
  subject: `${code} là mã đặt lại mật khẩu ${GAME_NAME}`,
  text: `Mã đặt lại mật khẩu của bạn: ${code}\n\nMã dùng được trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua: mật khẩu vẫn như cũ.`,
})

export const buildExistingAccountMail = (to: string): Mail => ({
  to,
  subject: `Bạn đã có tài khoản ${GAME_NAME}`,
  text: `Có người vừa đăng ký ${GAME_NAME} bằng email này, nhưng email đã có tài khoản.\n\nNếu là bạn, hãy đăng nhập, hoặc chọn "Quên mật khẩu?" để đặt lại. Nếu không phải bạn, hãy bỏ qua: tài khoản vẫn an toàn.`,
})

/** Chỉ dùng khi phát triển: in email (có mã) ra terminal, và ghi vào file nếu có outboxPath (e2e đọc mã từ đó). */
export function createDevMailer(outboxPath?: string): Mailer {
  return {
    async send(mail) {
      console.log(`\n[mail:dev] Tới: ${mail.to}\n[mail:dev] ${mail.subject}\n`)
      if (outboxPath) appendFileSync(outboxPath, JSON.stringify(mail) + '\n')
    },
  }
}

export function createSmtpMailer(opts: {
  host: string
  port: number
  user: string
  password: string
  from: string
}): Mailer {
  const transport = nodemailer.createTransport({
    host: opts.host,
    port: opts.port,
    secure: opts.port === 465,
    requireTLS: opts.port !== 465, // không bao giờ gửi mã qua kết nối không mã hoá
    auth: { user: opts.user, pass: opts.password },
    connectionTimeout: 10_000, // mặc định 2 phút: quá lâu khi người chơi đang chờ
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })
  return {
    async send(mail) {
      await transport.sendMail({ from: { name: GAME_NAME, address: opts.from }, ...mail })
    },
  }
}

/** null = không gửi được email, phải tắt phần tài khoản. */
export function createMailerFromEnv(env: NodeJS.ProcessEnv = process.env): Mailer | null {
  if (env.SMTP_USER && env.SMTP_PASSWORD) {
    const user = env.SMTP_USER
    return createSmtpMailer({
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SMTP_PORT || 465),
      user,
      password: env.SMTP_PASSWORD,
      from: env.MAIL_FROM || user,
    })
  }
  if (env.NODE_ENV === 'production') {
    console.error('[mail] thiếu SMTP_USER/SMTP_PASSWORD ở production -> tắt tài khoản, vẫn cho chơi khách')
    return null
  }
  console.warn('[mail] chưa cấu hình SMTP -> mã xác nhận in ra terminal này')
  return createDevMailer(env.MAIL_OUTBOX)
}
