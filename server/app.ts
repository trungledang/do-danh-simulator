import express, { type ErrorRequestHandler } from 'express'
import type { MeResponse } from '../shared/contract'
import { scenariosFor } from '../shared/scenarios'
import { createAccountContext } from './account/context'
import { createEntitlementServiceFromEnv, type EntitlementService } from './billing/entitlements'
import { createGoogleRoutes } from './account/googleRoutes'
import type { GoogleVerifier } from './account/googleVerifier'
import { createLoginRoutes } from './account/loginRoutes'
import type { Mailer } from './account/mailer'
import { createPasswordResetRoutes } from './account/passwordResetRoutes'
import { createProfileRoutes } from './account/profileRoutes'
import { createRegisterRoutes } from './account/registerRoutes'
import { toMe } from './account/session'
import { createVisionFromEnv, type VisionLlm } from './ai/vision'
import { createDossierRoutes } from './contacts/dossierRoutes'
import { createSiteGuard, type SiteGuard } from './demo/siteGuard'
import { createWebRoutes } from './demo/webStatic'
import { createImportRoutes, SCREENSHOT_PATH } from './contacts/importRoutes'
import { createGameRoutes } from './game/gameRoutes'
import { createPlayRoutes } from './game/playRoutes'
import type { Llm } from './llm'
import { createNoteRoutes } from './notes/noteRoutes'
import { createPresendRoutes } from './presend/presendRoutes'
import { createRateLimiter } from './rateLimiter'
import { AUTOPSY_PATH, createAutopsyRoutes } from './rehearsal/autopsyRoutes'
import { createRehearsalRoutes } from './rehearsal/rehearsalRoutes'
import { rehearsalSecretFromEnv } from './rehearsal/token'
import type { Store } from './store'

export interface AiLimits {
  user: number
  /** cho mỗi IP, không phải mỗi người: cả lớp học có thể chung một mạng */
  guestIp: number
}

export const DEFAULT_AI_LIMITS: AiLimits = { user: 10, guestIp: 30 }

const REHEARSAL_TURN_PATH = '/api/rehearsal/turn'
/** 25 tin × 3000 ký tự × tối đa 3 byte UTF-8 ≈ 225KB, cộng token (≤ 16.000 ký tự) */
const REHEARSAL_TURN_BODY_LIMIT = '300kb'
/** Autopsy (W4): tới 30 tin × 3000 ký tự × tối đa 3 byte UTF-8 ≈ 270KB, cộng mã lý do */
const AUTOPSY_BODY_LIMIT = '400kb'

export interface AppDeps {
  llm: Llm
  /** thiếu store hoặc mailer = tắt phần tài khoản, chỉ chơi khách */
  store?: Store | null
  mailer?: Mailer | null
  /** thiếu = không có nút đăng nhập Google */
  google?: GoogleVerifier | null
  now?: () => number
  /** số lần gọi AI mỗi phút, tính cả lượt chơi và Quân sư */
  aiLimitsPerMinute?: AiLimits
  /** cookie chỉ đi qua HTTPS; bật ở production */
  isSecure?: boolean
  /** số proxy đứng trước server, để req.ip là IP thật của người chơi */
  trustProxy?: number
  /** hạn mức theo ngày và tính năng theo gói (v3.0); thiếu = đọc từ biến môi trường */
  entitlements?: EntitlementService
  /** khoá ký token phiên tập của khách (v3.0 W1); thiếu = REHEARSAL_SECRET hoặc khoá ngẫu nhiên */
  rehearsalSecret?: Buffer
  /** đọc ảnh chụp đoạn chat (v3.0 W2); undefined = theo biến môi trường, null = tắt (luôn mời dán chữ) */
  vision?: VisionLlm | null
  /** bản dùng thử công khai (F79, PUBLIC_DEMO=true): FE hiện lời báo riêng tư trước khi dùng */
  isPublicDemo?: boolean
  /** ngân sách AI chung của cả trang (F79); thiếu = không giới hạn */
  siteGuard?: SiteGuard
  /** true = mở GET /api/debug/ip để kiểm TRUST_PROXY sau khi deploy (F79). Tắt sau khi kiểm xong */
  isIpDebug?: boolean
  /** thư mục bản build của FE để phát cùng /api (F79); thiếu = chỉ API */
  webDir?: string | null
}

// Lỗi ngoài dự kiến: trả JSON gọn, không lộ stack. Không log body vì có thể chứa mật khẩu.
const handleError: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err)
  const status = Number((err as { status?: number }).status)
  if (status >= 400 && status < 500) return void res.status(status).json({ error: 'Yêu cầu không hợp lệ' })
  console.error(`[api] ${req.method} ${req.path} lỗi:`, (err as Error).message)
  res.status(500).json({ error: 'Có lỗi xảy ra, thử lại nhé' })
}

export function createApp(appDeps: AppDeps) {
  const siteGuard = appDeps.siteGuard ?? createSiteGuard({ dailyBudget: null })
  // F79: mọi lời gọi AI đi qua siteGuard để nhận ra lúc nhà cung cấp hết quota (429)
  const deps: AppDeps = { ...appDeps, llm: siteGuard.wrap(appDeps.llm) }
  const app = express()
  if (deps.trustProxy) app.set('trust proxy', deps.trustProxy)
  // Route nhập ảnh có bộ đọc body riêng tới 7MB (importRoutes.ts). Lượt phiên tập 300KB: phiên không lưu gửi lại
  // cửa sổ trí nhớ tới 25 tin, ở kênh email mỗi tin tới 3000 ký tự (W3). Mọi route khác giữ 50KB.
  const json = express.json({ limit: '50kb' })
  const rehearsalTurnJson = express.json({ limit: REHEARSAL_TURN_BODY_LIMIT })
  const autopsyJson = express.json({ limit: AUTOPSY_BODY_LIMIT })
  app.use((req, res, next) => {
    if (req.path === SCREENSHOT_PATH) return next()
    if (req.path === AUTOPSY_PATH) return autopsyJson(req, res, next)
    return req.path === REHEARSAL_TURN_PATH || req.path === '/api/rehearsal/hint' ? rehearsalTurnJson(req, res, next) : json(req, res, next)
  })

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  // F79: chỉ khi DEBUG_CLIENT_IP=true. Trả đúng IP server đang dùng để giới hạn lượt, để chủ trang so với IP thật của mình.
  if (deps.isIpDebug) app.get('/api/debug/ip', (req, res) => void res.json({ ip: req.ip ?? '', forwardedFor: req.ips }))

  // ?lang=en trả bản viết bản địa tiếng Anh (v3.0 W0, F40); không gửi hoặc giá trị lạ = tiếng Việt như v2.
  app.get('/api/scenarios', (req, res) => {
    res.json(scenariosFor(req.query.lang === 'en' ? 'en' : 'vi'))
  })

  const account =
    deps.store && deps.mailer
      ? createAccountContext({
          store: deps.store,
          mailer: deps.mailer,
          now: deps.now ?? Date.now,
          isSecure: deps.isSecure ?? false,
        })
      : null

  app.get('/api/me', (req, res) => {
    const user = account?.sessions.findUser(req)
    const body: MeResponse = { user: user ? toMe(user) : null, accountsEnabled: account !== null }
    if (account && deps.google) body.googleClientId = deps.google.clientId
    if (deps.isPublicDemo) body.publicDemo = true
    res.json(body)
  })
  if (account) {
    app.use('/api/auth', createRegisterRoutes(account))
    app.use('/api/auth', createLoginRoutes(account))
    app.use('/api/auth', createPasswordResetRoutes(account))
    if (deps.google) app.use('/api/auth', createGoogleRoutes(account, deps.google))
    app.use('/api/me', createProfileRoutes(account, deps.google ?? null))
    app.use('/api/games', createGameRoutes(account))
  }

  const now = deps.now ?? Date.now
  const aiLimits = deps.aiLimitsPerMinute ?? DEFAULT_AI_LIMITS
  const createAiLimiter = (max: number) => createRateLimiter({ max, windowMs: 60_000, now })
  // Một bộ đếm theo phút dùng chung cho /api/turn và /api/rehearsal: đổi đường không lách được giới hạn.
  const limits = { aiByUser: createAiLimiter(aiLimits.user), aiByGuestIp: createAiLimiter(aiLimits.guestIp), site: siteGuard }
  const entitlements = deps.entitlements ?? createEntitlementServiceFromEnv(deps.store ?? null, process.env, now)
  // /api/rehearsal, /api/dossiers, /api/import, /api/presend phải đứng trước bộ route /api chung để không bị nuốt.
  // Phân tích sau trận (v3.0 W4, F61): /api/rehearsal/autopsy, cùng cổng chống spam và hạn mức ngày.
  app.use('/api/rehearsal', createAutopsyRoutes({ llm: deps.llm, account, entitlements, limits }))
  app.use(
    '/api/rehearsal',
    createRehearsalRoutes({
      llm: deps.llm,
      account,
      entitlements,
      limits,
      secret: deps.rehearsalSecret ?? rehearsalSecretFromEnv(),
      now,
    }),
  )
  app.use('/api/dossiers', createDossierRoutes({ llm: deps.llm, account, entitlements, limits, now }))
  app.use(
    '/api/import',
    createImportRoutes({ llm: deps.llm, vision: deps.vision === undefined ? createVisionFromEnv() : deps.vision, account, entitlements, limits }),
  )
  // Kiểm tra trước khi gửi (v3.0 W3, F58): khách dùng được, cùng cổng chống spam và hạn mức ngày.
  app.use('/api/presend', createPresendRoutes({ llm: deps.llm, account, entitlements, limits }))
  // Sổ tay (v3.0 W4, F62): chỉ người đã đăng nhập, không gọi AI.
  app.use('/api/notes', createNoteRoutes({ account, now }))
  app.use('/api', createPlayRoutes({ llm: deps.llm, account, limits }))
  if (deps.webDir) app.use(createWebRoutes(deps.webDir))

  app.use(handleError)

  return app
}
