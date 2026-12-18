import request from 'supertest'
import type { RegisterRequest } from '../../shared/contract'
import type { VisionLlm } from '../ai/vision'
import { createApp, type AiLimits } from '../app'
import { createMockLlm, type Llm } from '../llm'
import { createSqliteStore } from '../store'
import type { GoogleVerifier } from './googleVerifier'
import type { Mail } from './mailer'

export const PHO_BO: RegisterRequest = {
  email: 'ban@example.com',
  password: 'matkhau-123',
  displayName: 'Phở Bò',
  avatar: '🍜',
}

/** App với DB trong bộ nhớ, hộp thư giả và đồng hồ chỉnh được. */
export function createTestApp(
  opts: {
    llm?: Llm
    isSecure?: boolean
    aiLimitsPerMinute?: AiLimits
    google?: GoogleVerifier
    vision?: VisionLlm | null
    /** file DB tạm thay cho DB trong bộ nhớ, để test mở kết nối thứ hai và đếm dòng trực tiếp (F63) */
    dbPath?: string
  } = {},
) {
  const store = createSqliteStore(opts.dbPath ?? ':memory:')
  const inbox: Mail[] = []
  const clock = { now: 1_800_000_000_000 }
  const mail = { isBroken: false }
  const app = createApp({
    llm: opts.llm ?? createMockLlm(),
    store,
    mailer: {
      async send(m) {
        if (mail.isBroken) throw Object.assign(new Error(`550 hộp thư ${m.to} không tồn tại`), { code: 'EENVELOPE' })
        inbox.push(m)
      },
    },
    google: opts.google,
    now: () => clock.now,
    isSecure: opts.isSecure,
    aiLimitsPerMinute: opts.aiLimitsPerMinute,
    vision: opts.vision ?? null,
  })
  const readLastCode = () => /\d{6}/.exec(inbox.at(-1)?.text ?? '')?.[0] ?? 'không có mã'

  /** Một trình duyệt riêng, tự giữ cookie */
  const openBrowser = () => request.agent(app)

  /** Đăng ký và xác nhận xong, trả về trình duyệt đã đăng nhập */
  async function signUp(overrides: Partial<RegisterRequest> = {}) {
    const browser = openBrowser()
    const sent = await browser.post('/api/auth/register').send({ ...PHO_BO, ...overrides })
    await browser.post('/api/auth/verify').send({ pendingId: sent.body.pendingId, code: readLastCode() })
    return browser
  }

  return { app, store, inbox, clock, mail, readLastCode, openBrowser, signUp }
}

export const wrongCodeFor = (code: string) => (code === '000000' ? '000001' : '000000')
