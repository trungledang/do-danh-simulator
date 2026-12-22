import { Router, type Request, type Response } from 'express'
import type { ApiError, TurnResponse } from '../../shared/contract'
import { GAME } from '../../shared/contract'
import { findScenario, SCENARIOS } from '../../shared/scenarios'
import { getEarnedBadges } from '../../shared/stats'
import { requireUser, type AccountContext } from '../account/context'
import type { Llm } from '../llm'
import type { AiLimiters } from '../billing/admit'
import type { StoredGame } from '../store'
import { countTurnsUsed, parseHintRequest, parseMessage, parseTurnRequest } from '../validate'
import { askAdvisor, playTurn } from './gameMaster'

const AI_BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'
const QUAN_SU_BUSY = 'Quân sư đang uống trà, hỏi lại sau nhé'
const GAME_GONE = 'Ván này không còn nữa, bắt đầu ván mới nhé'

const SCENARIO_IDS = SCENARIOS.map((s) => s.id)

export interface PlayDeps {
  llm: Llm
  /** null = tắt tài khoản, chỉ chơi khách */
  account: AccountContext | null
  limits: AiLimiters
}

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

// /api/turn và /api/hint. Không có gameId: luồng khách, FE giữ điểm. Có gameId: server giữ điểm và hội thoại.
export function createPlayRoutes({ llm, account, limits }: PlayDeps): Router {
  const router = Router()
  // Ván đang chờ AI trả lời: chặn request thứ hai trước khi tốn tiền gọi AI.
  const busyGameIds = new Set<string>()

  /** false = đã tự trả 429. Không trừ lượt, FE giữ nguyên tin đang gõ */
  function checkAiLimit(req: Request, res: Response): boolean {
    const user = account?.sessions.findUser(req)
    const result = user ? limits.aiByUser.hit(user.id) : limits.aiByGuestIp.hit(req.ip ?? '')
    // F79: ngân sách chung của cả trang (bản dùng thử), sau giới hạn theo phút
    const site = result.isAllowed ? limits.site?.admit() : undefined
    if (result.isAllowed && (!site || site.isAllowed)) return true
    const retryAfterSeconds = site ? site.retryAfterSeconds : result.retryAfterSeconds
    const body: ApiError = {
      error: site ? site.error : `Bạn nhắn nhanh quá, chờ ${result.retryAfterSeconds} giây nhé`,
      retryAfterSeconds,
    }
    res.status(429).set('Retry-After', String(retryAfterSeconds)).json(body)
    return false
  }

  /** Ván đang dở của chính người này, hoặc tự trả lỗi và null */
  function findOwnGame(req: Request, res: Response): { ctx: AccountContext; userId: string; game: StoredGame } | null {
    if (!account) {
      sendError(res, 404, GAME_GONE)
      return null
    }
    const user = requireUser(account, req, res)
    if (!user) return null
    const game = account.store.findCurrentGame(user.id, account.now())
    // Không phân biệt "của người khác" với "đã hết": không cho dò id.
    if (!game || game.id !== req.body.gameId) {
      sendError(res, 404, GAME_GONE)
      return null
    }
    return { ctx: account, userId: user.id, game }
  }

  async function handleSavedTurn(req: Request, res: Response): Promise<void> {
    const message = parseMessage(req.body.message)
    if (!message.ok) return sendError(res, 400, message.error)
    const own = findOwnGame(req, res)
    if (!own) return
    const { ctx, userId, game } = own
    const scenario = findScenario(game.scenarioId)
    if (!scenario) return sendError(res, 404, GAME_GONE)
    if (busyGameIds.has(game.id)) return sendError(res, 409, 'Tin trước đang được trả lời, chờ chút nhé')
    if (!checkAiLimit(req, res)) return

    busyGameIds.add(game.id)
    try {
      const turn = await playTurn(llm, { ...game, scenario }, message.value)
      if (!turn) return sendError(res, 502, AI_BUSY)
      const { response, hasGuessedWish } = turn
      // Khủng hoảng: không ghi lượt này vào ván (không mất lượt, không lưu nội dung nhạy cảm).
      if (turn.isHalted) return void res.json(response)
      const isOver = response.status !== 'playing'
      const badgesBefore = isOver ? getEarnedBadges(ctx.store.listFinishedGames(userId), SCENARIO_IDS) : []
      const isSaved = ctx.store.saveTurn(
        game.id,
        {
          expectedTurnsUsed: game.turnsUsed,
          score: response.score,
          status: response.status,
          hasGuessedWish,
          history: [
            ...game.history,
            { role: 'user', text: message.value },
            { role: 'partner', text: response.reply, reasons: response.reasons, reasonCodes: response.reasonCodes },
          ],
        },
        ctx.now(),
      )
      if (!isSaved) return sendError(res, 409, GAME_GONE) // ván bị bỏ ở máy khác trong lúc chờ AI
      const body: TurnResponse = response
      if (isOver) {
        const badgesAfter = getEarnedBadges(ctx.store.listFinishedGames(userId), SCENARIO_IDS)
        body.newBadges = badgesAfter.filter((b) => !badgesBefore.includes(b))
      }
      res.json(body)
    } finally {
      busyGameIds.delete(game.id)
    }
  }

  async function handleSavedHint(req: Request, res: Response): Promise<void> {
    const own = findOwnGame(req, res)
    if (!own) return
    const { ctx, game } = own
    const scenario = findScenario(game.scenarioId)
    if (!scenario) return sendError(res, 404, GAME_GONE)
    if (!checkAiLimit(req, res)) return
    const hint = await askAdvisor(llm, { ...game, scenario })
    if (!hint) return sendError(res, 502, QUAN_SU_BUSY)
    ctx.store.countHint(game.id)
    res.json(hint)
  }

  router.post('/turn', async (req, res) => {
    if (req.body?.gameId !== undefined) return handleSavedTurn(req, res)
    const parsed = parseTurnRequest(req.body)
    if (!parsed.ok) return sendError(res, 400, parsed.error)
    const { scenarioId, score, history, message, difficulty, chatLang } = parsed.value

    const scenario = findScenario(scenarioId, chatLang)
    if (!scenario) return sendError(res, 404, 'Không tìm thấy kịch bản')
    const turnsUsed = countTurnsUsed(history)
    if (turnsUsed >= GAME.MAX_TURNS) return sendError(res, 400, 'Đã hết lượt')
    if (!checkAiLimit(req, res)) return

    const turn = await playTurn(llm, { scenario, score, turnsUsed, history, difficulty }, message)
    if (!turn) return sendError(res, 502, AI_BUSY)
    res.json(turn.response)
  })

  router.post('/hint', async (req, res) => {
    if (req.body?.gameId !== undefined) return handleSavedHint(req, res)
    const parsed = parseHintRequest(req.body)
    if (!parsed.ok) return sendError(res, 400, parsed.error)
    const { scenarioId, score, history, chatLang } = parsed.value

    const scenario = findScenario(scenarioId, chatLang)
    if (!scenario) return sendError(res, 404, 'Không tìm thấy kịch bản')
    if (!checkAiLimit(req, res)) return

    const hint = await askAdvisor(llm, { scenario, score, history })
    if (!hint) return sendError(res, 502, QUAN_SU_BUSY)
    res.json(hint)
  })

  return router
}
