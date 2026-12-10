import express from 'express'
import { SCENARIOS } from '../shared/scenarios'
import type { Llm } from './llm'

export interface AppDeps {
  llm: Llm
}

export function createApp(deps: AppDeps) {
  const app = express()
  app.use(express.json({ limit: '50kb' }))
  app.locals.llm = deps.llm

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.get('/api/scenarios', (_req, res) => {
    res.json(SCENARIOS)
  })

  // TODO(B2): POST /api/turn — xem docs/api-contract.md và TASKS.md

  return app
}
