import express, { type ErrorRequestHandler } from 'express'
import type { HintResponse, MeResponse, TurnResponse } from '../shared/contract'
import { GAME } from '../shared/contract'
import {
  applyTurn,
  buildReasons,
  computeDelta,
  emotionFromScore,
  getStatus,
  isInstantBlock,
  parseHint,
  parseJudgeTurn,
} from '../shared/game'
import { findScenario, SCENARIOS } from '../shared/scenarios'
import { createAccountContext } from './account/context'
import { createLoginRoutes } from './account/loginRoutes'
import type { Mailer } from './account/mailer'
import { createPasswordResetRoutes } from './account/passwordResetRoutes'
import { createProfileRoutes } from './account/profileRoutes'
import { createRegisterRoutes } from './account/registerRoutes'
import { toMe } from './account/session'
import type { Llm } from './llm'
import { getPersona } from './personas'
import {
  buildHintSystemPrompt,
  buildTurnSystemPrompt,
  formatTranscript,
  HINT_JSON_SCHEMA,
  toLlmHistory,
  TURN_JSON_SCHEMA,
} from './prompt'
import type { Store } from './store'
import { countTurnsUsed, parseHintRequest, parseTurnRequest } from './validate'

const AI_BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'
const QUAN_SU_BUSY = 'Quân sư đang uống trà, hỏi lại sau nhé'

export interface AppDeps {
  llm: Llm
  /** thiếu store hoặc mailer = tắt phần tài khoản, chỉ chơi khách */
  store?: Store | null
  mailer?: Mailer | null
  now?: () => number
  /** cookie chỉ đi qua HTTPS; bật ở production */
  isSecure?: boolean
  /** số proxy đứng trước server, để req.ip là IP thật của người chơi */
  trustProxy?: number
}

// Lỗi ngoài dự kiến: trả JSON gọn, không lộ stack. Không log body vì có thể chứa mật khẩu.
const handleError: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err)
  const status = Number((err as { status?: number }).status)
  if (status >= 400 && status < 500) return void res.status(status).json({ error: 'Yêu cầu không hợp lệ' })
  console.error(`[api] ${req.method} ${req.path} lỗi:`, (err as Error).message)
  res.status(500).json({ error: 'Có lỗi xảy ra, thử lại nhé' })
}

export function createApp(deps: AppDeps) {
  const app = express()
  if (deps.trustProxy) app.set('trust proxy', deps.trustProxy)
  app.use(express.json({ limit: '50kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.get('/api/scenarios', (_req, res) => {
    res.json(SCENARIOS)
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
    res.json(body)
  })
  if (account) {
    app.use('/api/auth', createRegisterRoutes(account))
    app.use('/api/auth', createLoginRoutes(account))
    app.use('/api/auth', createPasswordResetRoutes(account))
    app.use('/api/me', createProfileRoutes(account))
  }

  app.post('/api/turn', async (req, res) => {
    const parsed = parseTurnRequest(req.body)
    if (!parsed.ok) return void res.status(400).json({ error: parsed.error })
    const { scenarioId, score, history, message, difficulty } = parsed.value

    const scenario = findScenario(scenarioId)
    if (!scenario) return void res.status(404).json({ error: 'Không tìm thấy kịch bản' })

    const turnsUsed = countTurnsUsed(history)
    if (turnsUsed >= GAME.MAX_TURNS) return void res.status(400).json({ error: 'Đã hết lượt' })

    let raw: string
    try {
      raw = await deps.llm.generateJson({
        system: buildTurnSystemPrompt(scenario, score, GAME.MAX_TURNS - turnsUsed),
        history: toLlmHistory(history),
        message,
        jsonSchema: TURN_JSON_SCHEMA,
      })
    } catch (err) {
      console.error('[turn] LLM lỗi:', (err as Error).message)
      return void res.status(502).json({ error: AI_BUSY })
    }

    const judged = parseJudgeTurn(raw)
    if (!judged) {
      console.error('[turn] output hỏng:', raw.slice(0, 200))
      return void res.status(502).json({ error: AI_BUSY })
    }

    // LLM nhận diện tín hiệu, code tính điểm (shared/game.ts).
    const blocked = isInstantBlock(judged.signals)
    const delta = blocked ? -score : computeDelta(judged.signals, score, difficulty ?? scenario.difficulty)
    const newScore = blocked ? 0 : applyTurn(score, delta) // block vượt giới hạn ±30/lượt
    const reasons = buildReasons(judged.signals)
    if (blocked) reasons.push('✗ Quá đáng: bị block ngay 🚫')
    const response: TurnResponse = {
      reply: judged.reply,
      delta,
      emotion: emotionFromScore(newScore),
      score: newScore,
      status: getStatus(newScore, turnsUsed + 1),
      reasons,
    }
    // Hết ván mới tiết lộ bí mật (để màn kết quả có "à hoá ra là thế", người chơi muốn chơi lại).
    if (response.status !== 'playing') response.secretWish = getPersona(scenario.id)?.secretWish
    res.json(response)
  })

  // Quân sư AI: chatbot hỗ trợ người chơi. Hội thoại gửi dạng transcript trong 1 tin
  // (Quân sư là người ngoài cuộc, không phải 1 bên của cuộc chat).
  app.post('/api/hint', async (req, res) => {
    const parsed = parseHintRequest(req.body)
    if (!parsed.ok) return void res.status(400).json({ error: parsed.error })
    const { scenarioId, score, history } = parsed.value

    const scenario = findScenario(scenarioId)
    if (!scenario) return void res.status(404).json({ error: 'Không tìm thấy kịch bản' })

    let raw: string
    try {
      raw = await deps.llm.generateJson({
        system: buildHintSystemPrompt(scenario, score),
        history: [],
        message: `Hội thoại đến giờ:\n${formatTranscript(history, scenario.partnerName)}\n\nGợi ý câu tiếp theo cho người chơi.`,
        jsonSchema: HINT_JSON_SCHEMA,
      })
    } catch (err) {
      console.error('[hint] LLM lỗi:', (err as Error).message)
      return void res.status(502).json({ error: QUAN_SU_BUSY })
    }

    const hint: HintResponse | null = parseHint(raw)
    if (!hint) {
      console.error('[hint] output hỏng:', raw.slice(0, 200))
      return void res.status(502).json({ error: QUAN_SU_BUSY })
    }
    res.json(hint)
  })

  app.use(handleError)

  return app
}
