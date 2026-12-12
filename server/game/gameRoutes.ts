import { Router } from 'express'
import type { ApiError, CurrentGameResponse, SavedGame, StartGameResponse } from '../../shared/contract'
import { startScoreFor } from '../../shared/game'
import { findScenario } from '../../shared/scenarios'
import { requireUser, type AccountContext } from '../account/context'
import type { StoredGame } from '../store'
import { parseDifficulty, parseScenarioId } from '../validate'

const toSavedGame = (g: StoredGame): SavedGame => ({
  gameId: g.id,
  scenarioId: g.scenarioId,
  difficulty: g.difficulty,
  score: g.score,
  turnsUsed: g.turnsUsed,
  history: g.history,
})

// /api/games: bắt đầu ván và lấy lại ván đang dở. Chỉ dành cho người đã đăng nhập.
export function createGameRoutes(ctx: AccountContext): Router {
  const { store, now } = ctx
  const router = Router()

  router.post('/', (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const sendInvalid = (status: number, error: string) => void res.status(status).json({ error } satisfies ApiError)
    const scenarioId = parseScenarioId(req.body?.scenarioId)
    if (!scenarioId.ok) return sendInvalid(400, scenarioId.error)
    const parsedDifficulty = parseDifficulty(req.body.difficulty)
    if (!parsedDifficulty.ok) return sendInvalid(400, parsedDifficulty.error)
    const scenario = findScenario(scenarioId.value)
    if (!scenario) return sendInvalid(404, 'Không tìm thấy kịch bản')

    if (req.body.replaceCurrent === true) store.abandonCurrentGame(user.id)
    const difficulty = parsedDifficulty.value ?? scenario.difficulty ?? 'medium'
    const game = store.createGame(
      user.id,
      {
        scenarioId: scenario.id,
        difficulty,
        score: startScoreFor(difficulty),
        history: [{ role: 'partner', text: scenario.opening }],
      },
      now(),
    )
    if (!game) return sendInvalid(409, 'Bạn đang có một ván dở')
    res.json({ game: toSavedGame(game) } satisfies StartGameResponse)
  })

  router.get('/current', (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const game = store.findCurrentGame(user.id, now())
    res.json({ game: game && toSavedGame(game) } satisfies CurrentGameResponse)
  })

  return router
}
