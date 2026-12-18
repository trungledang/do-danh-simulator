import { Router, type Request, type Response } from 'express'
import type {
  ApiError,
  ChatLang,
  ChatMessage,
  RehearsalDifficulty,
  RehearsalGoal,
  RehearsalMode,
  RehearsalState,
  RehearsalStatus,
  RehearsalTurnResponse,
  Scenario,
} from '../../shared/contract'
import { emotionFromScore } from '../../shared/game'
import { PATIENCE, startScoreForReason } from '../../shared/rules'
import { findScenario } from '../../shared/scenarios'
import type { AccountContext } from '../account/context'
import type { EntitlementService, Subject } from '../billing/entitlements'
import type { TurnLlms } from '../game/turnEngine'
import { runTurn } from '../game/turnEngine'
import type { Llm } from '../llm'
import { getPersona } from '../personas'
import type { RateLimiter } from '../rateLimiter'
import type { NewTurnNode, TurnNode } from '../store'
import { parseChatLang, parseMessage, parseScenarioId } from '../validate'
import { appendTurn, summarizedTurns, type Memory } from './memory'
import { hashWindow, signToken, TOKEN_TTL_MS, verifyToken, type RehearsalTokenState } from './token'

// /api/rehearsal: phiên tập v3 (F46). Hai chế độ: ranked (kiên nhẫn) và unlimited (trí nhớ cuộn).
// Đã đăng nhập: server giữ cây hội thoại trong DB. Khách hoặc "không lưu": token ký HMAC, không ghi DB.

const AI_BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'
const SESSION_GONE = 'Phiên tập này không còn nữa, bắt đầu phiên mới nhé'
const STALE = 'Phiên đã có lượt mới ở nơi khác, tải lại để xem nhé'
/** Cửa sổ dài nhất có thể: câu mở đầu + 11 lượt trước lần gộp đầu (xem memory.ts), chừa dư. */
const MAX_MEMORY_MESSAGES = 25
const MAX_MEMORY_TEXT = 1000

export interface RehearsalDeps {
  llm: Llm | TurnLlms
  account: AccountContext | null
  entitlements: EntitlementService
  limits: { aiByUser: RateLimiter; aiByGuestIp: RateLimiter }
  secret: Buffer
  now: () => number
}

const MODES: readonly RehearsalMode[] = ['ranked', 'unlimited']
const GOALS: readonly RehearsalGoal[] = ['apology', 'difficult_talk']
const DIFFICULTIES: readonly RehearsalDifficulty[] = ['easy', 'medium', 'hard', 'boss']

const sendError = (res: Response, status: number, error: string, extra: Partial<ApiError> = {}) => {
  const body: ApiError = { error, ...extra }
  res.status(status).json(body)
}

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T | null =>
  v === undefined ? fallback : allowed.includes(v as T) ? (v as T) : null

function parseMemory(v: unknown): ChatMessage[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_MEMORY_MESSAGES) return null
  const out: ChatMessage[] = []
  for (const m of v) {
    if (typeof m !== 'object' || m === null) return null
    const { role, text } = m as Record<string, unknown>
    if ((role !== 'user' && role !== 'partner') || typeof text !== 'string' || text.length > MAX_MEMORY_TEXT) return null
    out.push({ role, text })
  }
  return out
}

/** Trạng thái chung của một phiên, dù nằm trong DB hay trong token. */
interface LoadedSession {
  scenario: Scenario
  chatLang: ChatLang
  goalType: RehearsalGoal
  mode: RehearsalMode
  difficulty: RehearsalDifficulty
  score: number
  patience: number | null
  turnIndex: number
  secretWishClaimed: boolean
  status: RehearsalStatus
  memory: Memory
  /** DB: nút đang chọn để khoá lạc quan */
  activeNodeId?: string
  sessionId?: string
}

export function createRehearsalRoutes(deps: RehearsalDeps): Router {
  const { llm, account, entitlements, limits, secret, now } = deps
  const router = Router()
  const busy = new Set<string>()

  const userOf = (req: Request) => account?.sessions.findUser(req) ?? null
  const subjectOf = (req: Request): Subject => {
    const user = userOf(req)
    return user ? { userId: user.id } : { guestIp: req.ip ?? '' }
  }

  /** Chống spam theo phút (như /api/turn) rồi hạn mức theo ngày. false = đã tự trả 429. */
  function admit(req: Request, res: Response): boolean {
    const user = userOf(req)
    const minute = user ? limits.aiByUser.hit(user.id) : limits.aiByGuestIp.hit(req.ip ?? '')
    if (!minute.isAllowed) {
      res.set('Retry-After', String(minute.retryAfterSeconds))
      sendError(res, 429, `Bạn nhắn nhanh quá, chờ ${minute.retryAfterSeconds} giây nhé`, { retryAfterSeconds: minute.retryAfterSeconds })
      return false
    }
    const day = entitlements.consume(subjectOf(req), 'turns')
    if (!day.isAllowed) {
      res.set('Retry-After', String(day.retryAfterSeconds))
      sendError(res, 429, 'Hôm nay bạn đã tập hết lượt, mai quay lại nhé', { retryAfterSeconds: day.retryAfterSeconds })
      return false
    }
    return true
  }

  function stateOf(s: LoadedSession, extra: Partial<RehearsalState> = {}): RehearsalState {
    return {
      scenarioId: s.scenario.id,
      partnerName: s.scenario.partnerName,
      chatLang: s.chatLang,
      mode: s.mode,
      goalType: s.goalType,
      difficulty: s.difficulty,
      score: s.score,
      emotion: emotionFromScore(s.score),
      patience: s.patience,
      turnIndex: s.turnIndex,
      status: s.status,
      isEphemeral: s.sessionId === undefined,
      ...extra,
    }
  }

  function issueToken(s: LoadedSession): { token: string; memory: ChatMessage[] } {
    const state: RehearsalTokenState = {
      v: 1,
      scenarioId: s.scenario.id,
      chatLang: s.chatLang,
      goalType: s.goalType,
      mode: s.mode,
      difficulty: s.difficulty,
      score: s.score,
      patience: s.patience,
      turnIndex: s.turnIndex,
      secretWishClaimed: s.secretWishClaimed,
      status: s.status,
      summary: s.memory.summary,
      windowHash: hashWindow(s.memory.window),
      exp: now() + TOKEN_TTL_MS,
    }
    return { token: signToken(state, secret), memory: s.memory.window }
  }

  router.post('/sessions', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const id = parseScenarioId(body.scenarioId)
    if (!id.ok) return sendError(res, 400, id.error)
    const lang = parseChatLang(body.chatLang)
    if (!lang.ok) return sendError(res, 400, lang.error)
    const mode = oneOf(body.mode, MODES, 'ranked')
    const goalType = oneOf(body.goalType, GOALS, 'apology')
    if (!mode || !goalType) return sendError(res, 400, 'mode hoặc goalType không hợp lệ')
    const scenario = findScenario(id.value, lang.value)
    if (!scenario) return sendError(res, 404, 'Không tìm thấy kịch bản')
    const difficulty = oneOf(body.difficulty, DIFFICULTIES, scenario.difficulty ?? 'medium')
    if (!difficulty) return sendError(res, 400, 'difficulty không hợp lệ')

    const user = userOf(req)
    if (mode === 'unlimited' && !entitlements.can(entitlements.resolve(user?.id ?? null), 'unlimitedMode')) {
      return sendError(res, 403, 'Chế độ Tự do chưa mở cho tài khoản này')
    }

    const loaded: LoadedSession = {
      scenario,
      chatLang: lang.value,
      goalType,
      mode,
      difficulty,
      score: startScoreForReason(difficulty),
      patience: mode === 'ranked' ? PATIENCE.start : null,
      turnIndex: 0,
      secretWishClaimed: false,
      status: 'playing',
      memory: { window: [{ role: 'partner', text: scenario.opening }], summary: null },
    }

    if (user && account && body.isEphemeral !== true) {
      const opening: NewTurnNode = {
        turnIndex: 0,
        role: 'partner',
        payload: { text: scenario.opening },
        reasonCodes: [],
        delta: 0,
        score: loaded.score,
        patience: loaded.patience,
        secretWishClaimed: false,
        rollingSummary: null,
      }
      const row = account.store.createRehearsal(
        { userId: user.id, scenarioId: scenario.id, goalType, mode, difficulty, chatLang: lang.value },
        opening,
        now(),
      )
      return void res.status(201).json(stateOf({ ...loaded, sessionId: row.id }, { sessionId: row.id, opening: scenario.opening }))
    }
    res.status(201).json(stateOf(loaded, { ...issueToken(loaded), opening: scenario.opening }))
  })

  /** Đọc phiên từ DB hoặc token; tự trả lỗi và null nếu không được. */
  function load(req: Request, res: Response): LoadedSession | null {
    const body = (req.body ?? {}) as Record<string, unknown>
    if (typeof body.sessionId === 'string') {
      const user = userOf(req)
      if (!user || !account) {
        sendError(res, 401, 'Bạn cần đăng nhập để tập tiếp phiên này')
        return null
      }
      const row = account.store.findRehearsal(body.sessionId, user.id)
      const scenario = row && findScenario(row.scenarioId, row.chatLang)
      if (!row || !scenario || !row.activeNodeId) {
        sendError(res, 404, SESSION_GONE)
        return null
      }
      const path = account.store.listActivePath(row.id)
      const last = path.at(-1)!
      const turnIndex = last.turnIndex
      const from = summarizedTurns(turnIndex)
      const summary = path.findLast((n) => n.rollingSummary !== null)?.rollingSummary ?? null
      const window = path.filter((n) => n.turnIndex > from || (from === 0 && n.turnIndex === 0)).map(toMessage)
      return {
        scenario,
        chatLang: row.chatLang,
        goalType: row.goalType,
        mode: row.mode,
        difficulty: row.difficulty,
        score: last.score,
        patience: last.patience,
        turnIndex,
        secretWishClaimed: last.secretWishClaimed,
        status: row.status,
        memory: { window, summary },
        activeNodeId: row.activeNodeId,
        sessionId: row.id,
      }
    }
    const state = verifyToken(body.token, secret, now())
    const memory = parseMemory(body.memory)
    if (!state || !memory || hashWindow(memory) !== state.windowHash) {
      sendError(res, 400, SESSION_GONE)
      return null
    }
    const scenario = findScenario(state.scenarioId, state.chatLang)
    if (!scenario) {
      sendError(res, 404, SESSION_GONE)
      return null
    }
    return { ...state, scenario, memory: { window: memory, summary: state.summary } }
  }

  router.post('/turn', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const message = parseMessage(body.message)
    if (!message.ok) return sendError(res, 400, message.error)
    const session = load(req, res)
    if (!session) return
    if (session.status !== 'playing') return sendError(res, 409, SESSION_GONE)
    if (body.turnIndex !== session.turnIndex) return sendError(res, 409, STALE)
    const lockKey = session.sessionId ?? `token:${hashWindow(session.memory.window)}:${session.turnIndex}`
    if (busy.has(lockKey)) return sendError(res, 409, 'Tin trước đang được trả lời, chờ chút nhé')
    if (!admit(req, res)) return

    const subject = subjectOf(req)
    busy.add(lockKey)
    try {
      const result = await runTurn(
        llm,
        {
          scenario: session.scenario,
          score: session.score,
          turnsUsed: session.turnIndex,
          history: session.memory.window,
          difficulty: session.difficulty,
          goalType: session.goalType,
          mode: session.mode,
          patience: session.patience,
          secretWishClaimed: session.secretWishClaimed,
          rollingSummary: session.memory.summary ?? undefined,
        },
        message.value,
      )
      if (!result) {
        entitlements.refund(subject, 'turns') // AI lỗi không trừ lượt (blueprint ca 14)
        return sendError(res, 502, AI_BUSY)
      }

      if (result.kind === 'safety') {
        // Không chấm, không tính lượt, không lưu: giữ nguyên phiên, trả lại token cũ nếu có.
        entitlements.refund(subject, 'turns')
        const response: RehearsalTurnResponse = {
          ...stateOf(session, session.sessionId ? { sessionId: session.sessionId } : { token: body.token as string, memory: session.memory.window }),
          reply: result.notice.message,
          bubbles: [],
          delta: 0,
          reasonCodes: [...result.outcome.reasonCodes],
          safety: result.notice,
        }
        return void res.json(response)
      }

      const { outcome } = result
      const turnIndex = session.turnIndex + 1
      const memory = appendTurn(
        session.memory,
        { user: message.value, partner: result.reply, turnIndex },
        { lang: session.chatLang, partnerName: session.scenario.partnerName },
      )
      const next: LoadedSession = {
        ...session,
        score: outcome.score,
        patience: outcome.patience,
        turnIndex,
        secretWishClaimed: outcome.secretWishClaimed,
        status: outcome.status,
        memory,
      }

      let extra: Partial<RehearsalState>
      if (session.sessionId && session.activeNodeId && account) {
        const common = { turnIndex, score: outcome.score, patience: outcome.patience, secretWishClaimed: outcome.secretWishClaimed }
        const isSaved = account.store.appendRehearsalTurn(
          session.sessionId,
          session.activeNodeId,
          { ...common, role: 'user', payload: { text: message.value }, reasonCodes: [], delta: 0, rollingSummary: null },
          {
            ...common,
            role: 'partner',
            payload: { text: result.reply, bubbles: result.bubbles },
            reasonCodes: [...outcome.reasonCodes],
            delta: outcome.delta,
            rollingSummary: memory.summary !== session.memory.summary ? memory.summary : null,
          },
          outcome.status,
          now(),
        )
        if (!isSaved) {
          entitlements.refund(subject, 'turns')
          return sendError(res, 409, STALE)
        }
        extra = { sessionId: session.sessionId }
      } else {
        extra = issueToken(next)
      }

      const response: RehearsalTurnResponse = {
        ...stateOf(next, extra),
        reply: result.reply,
        bubbles: result.bubbles,
        delta: outcome.delta,
        reasonCodes: [...outcome.reasonCodes],
      }
      if (outcome.status !== 'playing') response.secretWish = getPersona(session.scenario.id, session.chatLang)?.secretWish
      res.json(response)
    } finally {
      busy.delete(lockKey)
    }
  })

  return router
}

const toMessage = (n: TurnNode): ChatMessage => ({ role: n.role, text: n.payload.text })
