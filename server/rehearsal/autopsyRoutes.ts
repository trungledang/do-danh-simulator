import { Router, type Response } from 'express'
import type {
  ApiError,
  AutopsyResponse,
  AutopsyTurn,
  ChatLang,
  PsychPrinciple,
  RehearsalChannel,
  RehearsalGoal,
} from '../../shared/contract'
import { AUTOPSY_LIMITS } from '../../shared/contract'
import { fallbackKeyLesson, fallbackWhy, isAutopsyVerdict, isPsychPrinciple, principleForCodes, verdictForDelta } from '../../shared/autopsy'
import { parseReasonCodes } from '../../shared/reasonCodes'
import { buildSafetyNotice, detectCrisis, type CrisisKind } from '../../shared/safety'
import { findScenario } from '../../shared/scenarios'
import type { AccountContext } from '../account/context'
import { filterRewrites } from '../ai/soundLikeMe'
import { createAdmit, type AdmitDeps } from '../billing/admit'
import { parseObject } from '../game/turnParse'
import type { Llm } from '../llm'
import { parseChatLang } from '../validate'
import { AUTOPSY_JSON_SCHEMA, AUTOPSY_TEMPERATURE, buildAutopsyMessage, buildAutopsySystemPrompt, type AutopsyPromptTurn } from './autopsyPrompt'

// POST /api/rehearsal/autopsy: "Phòng phân tích tâm lý" sau trận (v3.0 W4, F61, blueprint §6.5). Tốn 1 lượt AI.
// - Nguồn: phiên có lưu của chính người này (sessionId, đọc nhánh đang chọn) HOẶC các tin FE đang giữ (turns).
// - Khủng hoảng (code bắt ở bất kỳ tin nào): không gọi AI, không trừ lượt, trả phân tích bằng code kèm `safety`.
// - CODE quyết định verdict (từ delta), kiểm nguyên lý, kẹp độ dài, lọc câu viết lại; AI chỉ giải thích và viết lại.
// - AI lỗi hay trả rác: KHÔNG BAO GIỜ 502. Trả phần code (isPartial) và trả lại lượt. Không ghi gì vào DB.

export const AUTOPSY_PATH = '/api/rehearsal/autopsy'
const PARTNER_NAME_MAX = 40
const DELTA_LIMIT = 100

const GOALS: readonly RehearsalGoal[] = ['apology', 'difficult_talk']
const CHANNELS: readonly RehearsalChannel[] = ['chat', 'email']

const CRISIS_LESSON: Readonly<Record<ChatLang, string>> = Object.freeze({
  vi: 'Lúc này điều quan trọng nhất là bạn. Phần phân tích có thể đợi; hãy nói chuyện với một người bạn tin trước đã.',
  en: 'Right now the most important thing is you. The review can wait; please talk to someone you trust first.',
})

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T | null =>
  v === undefined || v === null ? fallback : allowed.includes(v as T) ? (v as T) : null

const chars = (s: string) => [...s].length
const clip = (s: string, max: number) => (chars(s) <= max ? s : [...s].slice(0, max - 1).join('').trimEnd() + '…')
const oneLine = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')

type Result<T> = { ok: true; value: T } | { ok: false; status: number; error: string }

/** Kiểm các tin FE gửi kèm (phiên không lưu). */
function parseTurns(v: unknown): Result<AutopsyPromptTurn[]> {
  const bad = (error: string): Result<AutopsyPromptTurn[]> => ({ ok: false, status: 400, error })
  if (!Array.isArray(v) || v.length === 0 || v.length > AUTOPSY_LIMITS.turns) return bad(`Gửi từ 1 tới ${AUTOPSY_LIMITS.turns} tin để phân tích`)
  const out: AutopsyPromptTurn[] = []
  for (const [index, item] of v.entries()) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return bad('Mỗi tin phải có text')
    const { text, reasonCodes, delta } = item as Record<string, unknown>
    const trimmed = typeof text === 'string' ? text.trim() : ''
    if (chars(trimmed) < 1 || chars(trimmed) > AUTOPSY_LIMITS.text) return bad(`Mỗi tin dài từ 1 tới ${AUTOPSY_LIMITS.text} ký tự`)
    if (delta !== undefined && delta !== null && (typeof delta !== 'number' || !Number.isFinite(delta))) return bad('delta phải là số')
    out.push({
      index,
      text: trimmed,
      reasonCodes: parseReasonCodes(reasonCodes),
      delta: typeof delta === 'number' ? Math.max(-DELTA_LIMIT, Math.min(DELTA_LIMIT, delta)) : null,
    })
  }
  return { ok: true, value: out }
}

interface AiItem {
  verdict?: unknown
  principle?: unknown
  why?: unknown
  rewrite?: unknown
}

/** Mục AI theo index: chỉ index nguyên có trong đầu vào, mục trùng index sau bị bỏ. */
function matchAiItems(raw: unknown, indexes: ReadonlySet<number>): Map<number, AiItem> {
  const out = new Map<number, AiItem>()
  if (!Array.isArray(raw)) return out
  for (const item of raw) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) continue
    const { index } = item as Record<string, unknown>
    if (typeof index !== 'number' || !Number.isInteger(index) || !indexes.has(index) || out.has(index)) continue
    out.set(index, item as AiItem)
  }
  return out
}

export interface AutopsyContext {
  lang: ChatLang
  goalType: RehearsalGoal
  channel: RehearsalChannel
}

/** Ghép kết quả một tin: phần code luôn có; phần AI (nếu có) chỉ được giữ khi qua kiểm tra. */
export function buildAutopsyTurn(t: AutopsyPromptTurn, ai: AiItem | undefined, ctx: AutopsyContext): AutopsyTurn {
  const verdict = t.delta !== null ? verdictForDelta(t.delta) : ai && isAutopsyVerdict(ai.verdict) ? ai.verdict : 'mixed'
  // face_vi là thể diện kiểu Việt: AI chọn nó cho cuộc nhắn tiếng Anh thì dùng nguyên lý suy từ mã lý do.
  const aiPrinciple: PsychPrinciple | null = ai && isPsychPrinciple(ai.principle) && !(ai.principle === 'face_vi' && ctx.lang === 'en') ? ai.principle : null
  const principle = aiPrinciple ?? principleForCodes(t.reasonCodes, ctx.goalType, ctx.lang)
  const why = oneLine(ai?.why)
  const turn: AutopsyTurn = {
    index: t.index,
    text: t.text,
    verdict,
    principle,
    why: why ? clip(why, AUTOPSY_LIMITS.why) : fallbackWhy(principle, ctx.lang),
    reasonCodes: [...t.reasonCodes],
  }
  if (verdict !== 'good' && ai) {
    // Cùng bộ lọc "nghe như mình" với /api/presend; dài quá giới hạn thì bỏ, không cắt giữa câu.
    const [rewrite] = filterRewrites([ai.rewrite], t.text, { channel: ctx.channel, lang: ctx.lang, max: 1 })
    if (rewrite && chars(rewrite) <= AUTOPSY_LIMITS.rewrite) turn.rewrite = rewrite
  }
  return turn
}

export interface AutopsyDeps extends AdmitDeps {
  llm: Llm
  account: AccountContext | null
}

export function createAutopsyRoutes(deps: AutopsyDeps): Router {
  const { llm, account } = deps
  const { userOf, admit, refund } = createAdmit(deps)
  const router = Router()

  router.post('/autopsy', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const hasSession = body.sessionId !== undefined && body.sessionId !== null
    const hasTurns = body.turns !== undefined && body.turns !== null
    if (hasSession === hasTurns) return sendError(res, 400, 'Gửi đúng một nguồn: sessionId hoặc turns')
    if (body.partnerName !== undefined && body.partnerName !== null && typeof body.partnerName !== 'string') {
      return sendError(res, 400, 'partnerName phải là chữ')
    }
    let partnerName = typeof body.partnerName === 'string' ? body.partnerName.trim() : ''
    if (chars(partnerName) > PARTNER_NAME_MAX) return sendError(res, 400, `Tên tối đa ${PARTNER_NAME_MAX} ký tự`)
    let goalType = oneOf(body.goalType, GOALS, 'apology')
    if (!goalType) return sendError(res, 400, 'goalType không hợp lệ')
    let channel = oneOf(body.channel, CHANNELS, 'chat')
    if (!channel) return sendError(res, 400, 'channel không hợp lệ')
    const langResult = parseChatLang(body.chatLang)
    if (!langResult.ok) return sendError(res, 400, langResult.error)
    let lang = langResult.value

    let turns: AutopsyPromptTurn[]
    if (hasSession) {
      if (typeof body.sessionId !== 'string' || body.sessionId === '') return sendError(res, 400, 'sessionId không hợp lệ')
      const user = userOf(req)
      if (!user || !account) return sendError(res, 401, 'Bạn cần đăng nhập để xem phân tích phiên đã lưu')
      const row = account.store.findRehearsal(body.sessionId, user.id)
      if (!row) return sendError(res, 404, 'Không tìm thấy phiên tập này')
      // Nhánh đang chọn: mỗi tin người chơi kèm kết quả nằm ở tin nhân vật ngay sau nó (mã lý do, delta).
      const path = account.store.listActivePath(row.id)
      const all: AutopsyPromptTurn[] = []
      path.forEach((node, i) => {
        if (node.role !== 'user') return
        const reply = path[i + 1]?.role === 'partner' ? path[i + 1] : undefined
        all.push({ index: all.length, text: node.payload.text, reasonCodes: parseReasonCodes(reply?.reasonCodes), delta: reply ? reply.delta : null })
      })
      if (all.length === 0) return sendError(res, 400, 'Phiên này chưa có tin nào để phân tích')
      turns = all.slice(-AUTOPSY_LIMITS.turns) // phiên Tự do rất dài: chỉ 30 tin cuối, index vẫn tính từ tin đầu của nhánh
      goalType = row.goalType
      channel = row.channel
      lang = row.chatLang
      const savedName = row.dossierId ? account.store.findDossier(row.dossierId, user.id)?.name : row.scenarioId ? findScenario(row.scenarioId, row.chatLang)?.partnerName : undefined
      if (savedName) partnerName = savedName
    } else {
      const parsed = parseTurns(body.turns)
      if (!parsed.ok) return sendError(res, parsed.status, parsed.error)
      turns = parsed.value
    }
    const ctx: AutopsyContext = { lang, goalType, channel }

    const codeOnly = (extra: Partial<AutopsyResponse> = {}) => {
      const analysed = turns.map((t) => buildAutopsyTurn(t, undefined, ctx))
      const response: AutopsyResponse = { turns: analysed, keyLesson: fallbackKeyLesson(analysed, goalType, lang), isPartial: true, ...extra }
      res.json(response)
    }

    // 1. Lớp code: tin nào có dấu hiệu khủng hoảng thì không gửi cả trận cho AI, không trừ lượt.
    const crisis = turns.map((t) => detectCrisis(t.text)).find((k): k is CrisisKind => k !== null)
    if (crisis) return codeOnly({ keyLesson: CRISIS_LESSON[lang], safety: buildSafetyNotice(crisis, lang) })

    if (!admit(req, res, 'turns')) return

    // 2. Một lần gọi AI cho cả trận. Lỗi hay sai dạng thì xuống phần code.
    let raw: string | null = null
    try {
      raw = await llm.generateJson({
        system: buildAutopsySystemPrompt({ lang, goalType, channel, partnerName }),
        history: [],
        message: buildAutopsyMessage(turns, { lang, goalType, channel, partnerName }),
        jsonSchema: AUTOPSY_JSON_SCHEMA,
        temperature: AUTOPSY_TEMPERATURE,
      })
    } catch (err) {
      console.error('[autopsy] LLM lỗi:', (err as Error).message)
    }
    const data = raw === null ? null : parseObject(raw)
    const items = matchAiItems(data?.turns, new Set(turns.map((t) => t.index)))
    // JSON hợp lệ mà không khớp được tin nào (sai dạng, index lạ) cũng coi là AI lỗi (common_errors.md).
    if (!data || items.size === 0) {
      if (raw !== null) console.error('[autopsy] output hỏng:', raw.slice(0, 200))
      refund(req) // AI lỗi không tính lượt
      return codeOnly()
    }

    // 3. Code ghép: mỗi tin đúng một lần, theo thứ tự, giữ nguyên văn và mã lý do gốc.
    const analysed = turns.map((t) => buildAutopsyTurn(t, items.get(t.index), ctx))
    const lesson = oneLine(data.keyLesson)
    const response: AutopsyResponse = {
      turns: analysed,
      keyLesson: lesson ? clip(lesson, AUTOPSY_LIMITS.keyLesson) : fallbackKeyLesson(analysed, goalType, lang),
      isPartial: false,
    }
    res.json(response)
  })

  return router
}
