import express from 'express'
import type { TurnResponse } from '../shared/contract'
import { GAME } from '../shared/contract'
import { applyTurn, getStatus, parseAiTurn } from '../shared/game'
import { findScenario, SCENARIOS } from '../shared/scenarios'
import type { Llm } from './llm'
import { buildTurnSystemPrompt, toLlmHistory, TURN_JSON_SCHEMA } from './prompt'
import { countTurnsUsed, parseTurnRequest } from './validate'

const AI_BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'

export interface AppDeps {
  llm: Llm
}

export function createApp(deps: AppDeps) {
  const app = express()
  app.use(express.json({ limit: '50kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.get('/api/scenarios', (_req, res) => {
    res.json(SCENARIOS)
  })

  app.post('/api/turn', async (req, res) => {
    const parsed = parseTurnRequest(req.body)
    if (!parsed.ok) return void res.status(400).json({ error: parsed.error })
    const { scenarioId, score, history, message } = parsed.value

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

    const ai = parseAiTurn(raw)
    if (!ai) {
      console.error('[turn] output hỏng:', raw.slice(0, 200))
      return void res.status(502).json({ error: AI_BUSY })
    }

    const newScore = applyTurn(score, ai.delta)
    const response: TurnResponse = { ...ai, score: newScore, status: getStatus(newScore, turnsUsed + 1) }
    res.json(response)
  })

  return app
}
