import { Router, type Request, type Response } from 'express'
import type {
  ApiError,
  ChatLang,
  ChatMessage,
  DossierInput,
  XRayHighlight,
  ReasonCode,
  RehearsalChannel,
  RehearsalDifficulty,
  RehearsalForkRequest,
  RehearsalGoal,
  RehearsalMode,
  RehearsalNode,
  RehearsalState,
  RehearsalStatus,
  RehearsalTreeResponse,
  RehearsalTurnResponse,
  ReplyBubble,
  Scenario,
} from '../../shared/contract'
import { EMAIL_LIMITS } from '../../shared/contract'
import { emotionFromScore } from '../../shared/game'
import { patienceFor, startScoreForReason } from '../../shared/rules'
import { findScenario } from '../../shared/scenarios'
import type { AccountContext } from '../account/context'
import { createAdmit } from '../billing/admit'
import type { EntitlementService } from '../billing/entitlements'
import type { TurnLlms } from '../game/turnEngine'
import { askAdvisor } from '../game/gameMaster'
import { runTurn } from '../game/turnEngine'
import type { Llm } from '../llm'
import { getPersona, type PersonaProfile } from '../personas'
import type { RateLimiter } from '../rateLimiter'
import type { NewTurnNode, StoredDossier, TurnNode } from '../store'
import { parseChatLang, parseEmailBody, parseEmailSubject, parseMessage, parseScenarioId } from '../validate'
import { buildCharacter, checkDossierInput, checkOpening, checkSeed, seedSummary } from './character'
import { appendTurn, summarizedTurns, type Memory } from './memory'
import { hashWindow, signToken, TOKEN_TTL_MS, verifyToken, type RehearsalTokenState } from './token'

// /api/rehearsal: phiên tập v3 (F46; W2: F51 nhân vật từ hồ sơ, F52 cây và rẽ nhánh). Hai chế độ: ranked (kiên nhẫn) và unlimited (trí nhớ cuộn).
// Đã đăng nhập: server giữ cây hội thoại trong DB (rẽ nhánh được). Khách, "không lưu" hoặc nhân vật gửi kèm:
// token mã hoá, không ghi DB.
// Nhân vật đến từ một trong ba nguồn: kịch bản có sẵn, hồ sơ đã lưu, hoặc hồ sơ gửi kèm (tạo nhanh, nhập ảnh).

const AI_BUSY = 'Nhân vật đang bận suy nghĩ, thử lại nhé'
const SESSION_GONE = 'Phiên tập này không còn nữa, bắt đầu phiên mới nhé'
const STALE = 'Phiên đã có lượt mới ở nơi khác, tải lại để xem nhé'
const BUSY = 'Tin trước đang được trả lời, chờ chút nhé'
/** Cửa sổ dài nhất có thể: câu mở đầu + 11 lượt trước lần gộp đầu (xem memory.ts), chừa dư. */
const MAX_MEMORY_MESSAGES = 25
/** W3: thân thư email dài nhất (chat chỉ tới 500 ký tự, thư trả lời tới 900). */
const MAX_MEMORY_TEXT = EMAIL_LIMITS.body

export interface RehearsalDeps {
  llm: Llm | TurnLlms
  account: AccountContext | null
  entitlements: EntitlementService
  limits: { aiByUser: RateLimiter; aiByGuestIp: RateLimiter }
  secret: Buffer
  now: () => number
}

const MODES: readonly RehearsalMode[] = ['ranked', 'unlimited']
const CHANNELS: readonly RehearsalChannel[] = ['chat', 'email']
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

/** Nhân vật đang đóng: kịch bản để dựng prompt, hồ sơ (nếu có) và điều thầm mong để lộ ra khi hết phiên. */
interface Cast {
  scenario: Scenario
  profile?: PersonaProfile
  /** null = không có gì để lộ khi hết phiên */
  secretWish: string | null
  avatar?: string
  dossierId?: string
  /** hồ sơ mang theo trong token (phiên không lưu dựng từ hồ sơ) */
  character?: DossierInput
}

function castFromScenario(scenarioId: string, lang: ChatLang): Cast | null {
  const scenario = findScenario(scenarioId, lang)
  if (!scenario) return null
  return { scenario, secretWish: getPersona(scenario.id, lang)?.secretWish ?? null }
}

/** Hồ sơ đã lưu: bản đầy đủ (kể cả điều thầm mong đang ẩn) chỉ nằm trong prompt và token mã hoá. */
function dossierAsInput(d: StoredDossier): DossierInput {
  const { id: _id, userId: _u, createdAt: _c, updatedAt: _up, ...input } = d
  return input
}

function castFromDossier(d: DossierInput, opts: { id: 'dossier' | 'custom'; opening?: string | null; dossierId?: string }): Cast {
  const c = buildCharacter(d, opts)
  return { scenario: c.scenario, profile: c.profile, secretWish: c.secretWish, avatar: c.avatar, dossierId: opts.dossierId, character: d }
}

/** Trạng thái chung của một phiên, dù nằm trong DB hay trong token. */
interface LoadedSession {
  cast: Cast
  chatLang: ChatLang
  goalType: RehearsalGoal
  mode: RehearsalMode
  channel: RehearsalChannel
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

const toMessage = (n: TurnNode): ChatMessage => ({ role: n.role, text: n.payload.text })

const toNode = (n: TurnNode): RehearsalNode => {
  const { subject, xray } = n.payload
  const node: RehearsalNode = {
    id: n.id,
    parentId: n.parentNodeId,
    role: n.role,
    turnIndex: n.turnIndex,
    text: n.payload.text,
    delta: n.delta,
    score: n.score,
    patience: n.patience,
    reasonCodes: n.reasonCodes as ReasonCode[],
  }
  if (n.payload.bubbles) node.bubbles = n.payload.bubbles as ReplyBubble[]
  if (typeof subject === 'string') node.subject = subject
  if (Array.isArray(xray)) node.xray = xray as XRayHighlight[]
  return node
}

export function createRehearsalRoutes(deps: RehearsalDeps): Router {
  const { llm, account, entitlements, limits, secret, now } = deps
  const router = Router()
  /** Khoá theo phiên: một lượt hoặc một lần rẽ nhánh tại một thời điểm. */
  const busy = new Set<string>()

  const { userOf, subjectOf, admit, checkMinute } = createAdmit({ account, entitlements, limits })

  function stateOf(s: LoadedSession, extra: Partial<RehearsalState> = {}): RehearsalState {
    const state: RehearsalState = {
      scenarioId: s.cast.scenario.id,
      partnerName: s.cast.scenario.partnerName,
      chatLang: s.chatLang,
      mode: s.mode,
      goalType: s.goalType,
      channel: s.channel,
      difficulty: s.difficulty,
      score: s.score,
      emotion: emotionFromScore(s.score),
      patience: s.patience,
      patienceMax: s.mode === 'ranked' ? patienceFor(s.channel).max : null,
      turnIndex: s.turnIndex,
      status: s.status,
      isEphemeral: s.sessionId === undefined,
      ...extra,
    }
    if (s.cast.avatar) state.avatar = s.cast.avatar
    if (s.cast.dossierId) state.dossierId = s.cast.dossierId
    return state
  }

  function issueToken(s: LoadedSession): { token: string; memory: ChatMessage[] } {
    const state: RehearsalTokenState = {
      v: 1,
      scenarioId: s.cast.scenario.id,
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
    if (s.cast.character) state.character = s.cast.character
    if (s.cast.dossierId) state.dossierId = s.cast.dossierId
    if (s.channel !== 'chat') state.channel = s.channel
    return { token: signToken(state, secret), memory: s.memory.window }
  }

  router.post('/sessions', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const sources = [body.scenarioId, body.dossierId, body.character].filter((v) => v !== undefined && v !== null)
    if (sources.length !== 1) return sendError(res, 400, 'Chọn đúng một nhân vật: kịch bản, hồ sơ hoặc nhân vật gửi kèm')
    const mode = oneOf(body.mode, MODES, 'ranked')
    const goalType = oneOf(body.goalType, GOALS, 'apology')
    if (!mode || !goalType) return sendError(res, 400, 'mode hoặc goalType không hợp lệ')
    const channel = oneOf(body.channel, CHANNELS, 'chat')
    if (!channel) return sendError(res, 400, 'channel không hợp lệ')
    const opening = checkOpening(body.opening)
    if (!opening.ok) return sendError(res, 400, opening.error)
    const seed = checkSeed(body.seed)
    if (!seed.ok) return sendError(res, 400, seed.error)

    const user = userOf(req)
    let cast: Cast
    let chatLang: ChatLang
    let defaultDifficulty: RehearsalDifficulty
    if (body.scenarioId !== undefined && body.scenarioId !== null) {
      const id = parseScenarioId(body.scenarioId)
      if (!id.ok) return sendError(res, 400, id.error)
      const lang = parseChatLang(body.chatLang)
      if (!lang.ok) return sendError(res, 400, lang.error)
      const found = castFromScenario(id.value, lang.value)
      if (!found) return sendError(res, 404, 'Không tìm thấy kịch bản')
      cast = opening.value ? { ...found, scenario: { ...found.scenario, opening: opening.value } } : found
      chatLang = lang.value
      defaultDifficulty = found.scenario.difficulty ?? 'medium'
    } else if (body.dossierId !== undefined && body.dossierId !== null) {
      if (!user || !account) return sendError(res, 401, 'Bạn cần đăng nhập để tập với hồ sơ đã lưu')
      const dossier = typeof body.dossierId === 'string' ? account.store.findDossier(body.dossierId, user.id) : null
      if (!dossier) return sendError(res, 404, 'Không tìm thấy hồ sơ này')
      cast = castFromDossier(dossierAsInput(dossier), { id: 'dossier', opening: opening.value, dossierId: dossier.id })
      chatLang = cast.scenario.chatLang ?? 'vi'
      defaultDifficulty = dossier.reasonDifficulty
    } else {
      const checked = checkDossierInput(body.character)
      if (!checked.ok) return sendError(res, 400, checked.error)
      cast = castFromDossier(checked.value, { id: 'custom', opening: opening.value })
      chatLang = cast.scenario.chatLang ?? 'vi'
      defaultDifficulty = checked.value.reasonDifficulty
    }
    const difficulty = oneOf(body.difficulty, DIFFICULTIES, defaultDifficulty)
    if (!difficulty) return sendError(res, 400, 'difficulty không hợp lệ')

    if (mode === 'unlimited' && !entitlements.can(entitlements.resolve(user?.id ?? null), 'unlimitedMode')) {
      return sendError(res, 403, 'Chế độ Tự do chưa mở cho tài khoản này')
    }

    const firstLine = cast.scenario.opening
    const summary = seedSummary(seed.value, chatLang, cast.scenario.partnerName)
    const loaded: LoadedSession = {
      cast,
      chatLang,
      goalType,
      mode,
      channel,
      difficulty,
      score: startScoreForReason(difficulty),
      patience: mode === 'ranked' ? patienceFor(channel).start : null,
      turnIndex: 0,
      secretWishClaimed: false,
      status: 'playing',
      memory: { window: [{ role: 'partner', text: firstLine }], summary },
    }

    // Nhân vật gửi kèm luôn chạy kiểu không lưu: chưa có hồ sơ nào trong DB để phiên trỏ tới.
    const isSaved = user && account && body.isEphemeral !== true && body.character === undefined
    if (isSaved) {
      const openingNode: NewTurnNode = {
        turnIndex: 0,
        role: 'partner',
        payload: { text: firstLine },
        reasonCodes: [],
        delta: 0,
        score: loaded.score,
        patience: loaded.patience,
        secretWishClaimed: false,
        // Đoạn chat nhập vào sống như phần tóm tắt đầu tiên của trí nhớ cuộn.
        rollingSummary: summary,
      }
      const row = account.store.createRehearsal(
        {
          userId: user.id,
          scenarioId: cast.dossierId ? null : cast.scenario.id,
          dossierId: cast.dossierId ?? null,
          goalType,
          mode,
          channel,
          difficulty,
          chatLang,
        },
        openingNode,
        now(),
      )
      return void res.status(201).json(stateOf({ ...loaded, sessionId: row.id }, { sessionId: row.id, opening: firstLine }))
    }
    res.status(201).json(stateOf(loaded, { ...issueToken(loaded), opening: firstLine }))
  })

  /** Đọc phiên có lưu của người đang đăng nhập; tự trả lỗi và null nếu không được. */
  function loadSaved(req: Request, res: Response, sessionId: unknown): LoadedSession | null {
    const user = userOf(req)
    if (!user || !account) {
      sendError(res, 401, 'Bạn cần đăng nhập để tập tiếp phiên này')
      return null
    }
    const row = typeof sessionId === 'string' ? account.store.findRehearsal(sessionId, user.id) : null
    if (!row || !row.activeNodeId) {
      sendError(res, 404, SESSION_GONE)
      return null
    }
    const path = account.store.listActivePath(row.id)
    let cast: Cast | null = null
    if (row.dossierId) {
      const dossier = account.store.findDossier(row.dossierId, user.id)
      if (dossier) cast = castFromDossier(dossierAsInput(dossier), { id: 'dossier', opening: path[0]?.payload.text, dossierId: dossier.id })
    } else if (row.scenarioId) {
      cast = castFromScenario(row.scenarioId, row.chatLang)
    }
    const last = path.at(-1)
    if (!cast || !last) {
      sendError(res, 404, SESSION_GONE)
      return null
    }
    const turnIndex = last.turnIndex
    const from = summarizedTurns(turnIndex)
    const summary = path.findLast((n) => n.rollingSummary !== null)?.rollingSummary ?? null
    const window = path.filter((n) => n.turnIndex > from || (from === 0 && n.turnIndex === 0)).map(toMessage)
    return {
      cast,
      chatLang: row.chatLang,
      goalType: row.goalType,
      mode: row.mode,
      channel: row.channel,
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

  /** Đọc phiên từ DB hoặc token; tự trả lỗi và null nếu không được. */
  function load(req: Request, res: Response): LoadedSession | null {
    const body = (req.body ?? {}) as Record<string, unknown>
    if (typeof body.sessionId === 'string') return loadSaved(req, res, body.sessionId)
    const state = verifyToken(body.token, secret, now())
    const memory = parseMemory(body.memory)
    if (!state || !memory || hashWindow(memory) !== state.windowHash) {
      sendError(res, 400, SESSION_GONE)
      return null
    }
    let cast: Cast | null
    if (state.character) {
      const id = state.scenarioId === 'dossier' ? 'dossier' : 'custom'
      cast = castFromDossier(state.character, { id, dossierId: state.dossierId })
    } else {
      cast = castFromScenario(state.scenarioId, state.chatLang)
    }
    if (!cast) {
      sendError(res, 404, SESSION_GONE)
      return null
    }
    const { character: _c, dossierId: _d, summary, channel, ...rest } = state
    return { ...rest, channel: channel ?? 'chat', cast, memory: { window: memory, summary } }
  }

  // Như /api/hint, giới hạn theo phút. Điểm và hội thoại lấy từ phiên, không nhận bản nháp.
  router.post('/hint', async (req, res) => {
    const session = load(req, res)
    if (!session) return
    if (session.status !== 'playing' || req.body.turnIndex !== session.turnIndex) return sendError(res, 409, STALE)
    if (!checkMinute(req, res)) return
    const hint = await askAdvisor('combined' in llm ? llm.combined : llm, {
      scenario: session.cast.scenario,
      score: session.score,
      history: session.memory.window,
      goalType: session.goalType,
      channel: session.channel,
      profile: session.cast.profile,
    })
    if (!hint) return sendError(res, 502, AI_BUSY)
    res.json(hint)
  })

  router.post('/turn', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    // Thiếu hay rỗng thì báo ngay như W1; giới hạn độ dài theo kênh (chat 500, thư 3000) kiểm sau khi biết kênh.
    const pre = parseMessage(body.message)
    if (!pre.ok && (typeof body.message !== 'string' || body.message.trim() === '')) return sendError(res, 400, pre.error)
    const session = load(req, res)
    if (!session) return
    const isEmail = session.channel === 'email'
    const message = isEmail ? parseEmailBody(body.message) : parseMessage(body.message)
    if (!message.ok) return sendError(res, 400, message.error)
    const subjectInput = isEmail ? parseEmailSubject(body.subject) : ({ ok: true, value: undefined } as const)
    if (!subjectInput.ok) return sendError(res, 400, subjectInput.error)
    if (session.status !== 'playing') return sendError(res, 409, SESSION_GONE)
    if (body.turnIndex !== session.turnIndex) return sendError(res, 409, STALE)
    const lockKey = session.sessionId ?? `token:${hashWindow(session.memory.window)}:${session.turnIndex}`
    if (busy.has(lockKey)) return sendError(res, 409, BUSY)
    if (!admit(req, res)) return

    const subject = subjectOf(req)
    const { scenario } = session.cast
    busy.add(lockKey)
    try {
      const result = await runTurn(
        llm,
        {
          scenario,
          profile: session.cast.profile,
          score: session.score,
          turnsUsed: session.turnIndex,
          history: session.memory.window,
          difficulty: session.difficulty,
          goalType: session.goalType,
          mode: session.mode,
          patience: session.patience,
          secretWishClaimed: session.secretWishClaimed,
          rollingSummary: session.memory.summary ?? undefined,
          channel: session.channel,
        },
        message.value,
        { subject: subjectInput.value },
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
        { lang: session.chatLang, partnerName: scenario.partnerName },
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

      let extra: Partial<RehearsalTurnResponse>
      if (session.sessionId && session.activeNodeId && account) {
        const common = { turnIndex, score: outcome.score, patience: outcome.patience, secretWishClaimed: outcome.secretWishClaimed }
        const saved = account.store.appendRehearsalTurn(
          session.sessionId,
          session.activeNodeId,
          {
            ...common,
            role: 'user',
            payload: isEmail ? { text: message.value, ...(subjectInput.value ? { subject: subjectInput.value } : {}), xray: result.xray ?? [] } : { text: message.value },
            reasonCodes: [],
            delta: 0,
            rollingSummary: null,
          },
          {
            ...common,
            role: 'partner',
            payload: isEmail && result.replySubject ? { text: result.reply, bubbles: result.bubbles, subject: result.replySubject } : { text: result.reply, bubbles: result.bubbles },
            reasonCodes: [...outcome.reasonCodes],
            delta: outcome.delta,
            rollingSummary: memory.summary !== session.memory.summary ? memory.summary : null,
          },
          outcome.status,
          now(),
        )
        if (!saved) {
          entitlements.refund(subject, 'turns')
          return sendError(res, 409, STALE)
        }
        extra = { sessionId: session.sessionId, userNodeId: saved.userNodeId, partnerNodeId: saved.partnerNodeId }
      } else {
        extra = issueToken(next)
      }

      const response: RehearsalTurnResponse = {
        ...stateOf(next),
        reply: result.reply,
        bubbles: result.bubbles,
        delta: outcome.delta,
        reasonCodes: [...outcome.reasonCodes],
        ...extra,
      }
      if (isEmail) {
        response.xray = result.xray ?? []
        if (result.replySubject) response.replySubject = result.replySubject
      }
      if (outcome.status !== 'playing' && session.cast.secretWish) response.secretWish = session.cast.secretWish
      res.json(response)
    } finally {
      busy.delete(lockKey)
    }
  })

  function treeOf(s: LoadedSession): RehearsalTreeResponse {
    const nodes = account!.store.listRehearsalNodes(s.sessionId!).map(toNode)
    return { state: stateOf(s, { sessionId: s.sessionId }), nodes, activeNodeId: s.activeNodeId! }
  }

  // Cây hội thoại của một phiên có lưu: mọi nhánh, để FE vẽ lại sau khi tải trang và so hai nhánh.
  router.get('/sessions/:id', (req, res) => {
    const session = loadSaved(req, res, req.params.id)
    if (session) res.json(treeOf(session))
  })

  // Rẽ nhánh (blueprint ca 17): lùi nhánh đang chọn về ngay trước một tin của người chơi.
  // Nhánh cũ giữ nguyên trong cây; điểm, kiên nhẫn và trí nhớ lấy theo nút cha, không cộng dồn từ nhánh cũ.
  router.post('/sessions/:id/fork', (req, res) => {
    const { nodeId } = (req.body ?? {}) as Partial<RehearsalForkRequest>
    if (typeof nodeId !== 'string' || nodeId === '') return sendError(res, 400, 'Thiếu tin để rẽ nhánh')
    const session = loadSaved(req, res, req.params.id)
    if (!session) return
    const sessionId = session.sessionId!
    if (busy.has(sessionId)) return sendError(res, 409, BUSY)
    const node = account!.store.listRehearsalNodes(sessionId).find((n) => n.id === nodeId)
    if (!node || node.role !== 'user' || !node.parentNodeId) return sendError(res, 400, 'Chỉ rẽ nhánh được từ một tin bạn đã gửi')
    if (!account!.store.setRehearsalActiveNode(sessionId, session.activeNodeId!, node.parentNodeId, now())) {
      return sendError(res, 409, STALE)
    }
    const rewound = loadSaved(req, res, sessionId)
    if (rewound) res.json(treeOf(rewound))
  })

  return router
}
