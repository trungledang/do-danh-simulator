import { Router, type Request, type Response } from 'express'
import type { ApiError } from '../../shared/contract'
import { GAME } from '../../shared/contract'
import { findScenario } from '../../shared/scenarios'
import type { AccountContext } from '../account/context'
import type { Llm } from '../llm'
import type { RateLimiter } from '../rateLimiter'
import { countTurnsUsed, parseHintRequest, parseTurnRequest } from '../validate'
import { askAdvisor, playTurn } from './gameMaster'

const AI_BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'
const QUAN_SU_BUSY = 'Quân sư đang uống trà, hỏi lại sau nhé'

export interface PlayDeps {
  llm: Llm
  /** null = tắt tài khoản, chỉ chơi khách */
  account: AccountContext | null
  limits: { aiByUser: RateLimiter; aiByGuestIp: RateLimiter }
}

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

// /api/turn và /api/hint. FE giữ điểm và hội thoại.
export function createPlayRoutes({ llm, account, limits }: PlayDeps): Router {
  const router = Router()
  /** false = đã tự trả 429. Không trừ lượt, FE giữ nguyên tin đang gõ */
  function checkAiLimit(req: Request, res: Response): boolean {
    const user = account?.sessions.findUser(req)
    const result = user ? limits.aiByUser.hit(user.id) : limits.aiByGuestIp.hit(req.ip ?? '')
    if (result.isAllowed) return true
    const body: ApiError = {
      error: `Bạn nhắn nhanh quá, chờ ${result.retryAfterSeconds} giây nhé`,
      retryAfterSeconds: result.retryAfterSeconds,
    }
    res.status(429).set('Retry-After', String(result.retryAfterSeconds)).json(body)
    return false
  }

  router.post('/turn', async (req, res) => {
    const parsed = parseTurnRequest(req.body)
    if (!parsed.ok) return sendError(res, 400, parsed.error)
    const { scenarioId, score, history, message, difficulty } = parsed.value

    const scenario = findScenario(scenarioId)
    if (!scenario) return sendError(res, 404, 'Không tìm thấy kịch bản')
    const turnsUsed = countTurnsUsed(history)
    if (turnsUsed >= GAME.MAX_TURNS) return sendError(res, 400, 'Đã hết lượt')
    if (!checkAiLimit(req, res)) return

    const turn = await playTurn(llm, { scenario, score, turnsUsed, history, difficulty }, message)
    if (!turn) return sendError(res, 502, AI_BUSY)
    res.json(turn.response)
  })

  router.post('/hint', async (req, res) => {
    const parsed = parseHintRequest(req.body)
    if (!parsed.ok) return sendError(res, 400, parsed.error)
    const { scenarioId, score, history } = parsed.value

    const scenario = findScenario(scenarioId)
    if (!scenario) return sendError(res, 404, 'Không tìm thấy kịch bản')
    if (!checkAiLimit(req, res)) return

    const hint = await askAdvisor(llm, { scenario, score, history })
    if (!hint) return sendError(res, 502, QUAN_SU_BUSY)
    res.json(hint)
  })

  return router
}
