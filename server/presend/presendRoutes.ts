import { Router, type Response } from 'express'
import type {
  ApiError,
  ChatLang,
  PreSendImpact,
  PreSendResponse,
  ReasonCode,
  RehearsalChannel,
  RehearsalGoal,
  XRayHighlight,
} from '../../shared/contract'
import { PRESEND_LIMITS } from '../../shared/contract'
import { detectRobotic } from '../../shared/robotic'
import { NO_APOLOGY_SIGNALS, NO_DIFFICULT_TALK_SIGNALS, resolveTurn, type RubricSignals, type TurnOutcome } from '../../shared/rules'
import { buildSafetyNotice, detectCrisis, type CrisisKind } from '../../shared/safety'
import { buildXRay } from '../../shared/xray'
import { createAdmit, type AdmitDeps } from '../billing/admit'
import { applyEvidence, parseObject, parseV3Turn } from '../game/turnParse'
import type { Llm } from '../llm'
import { parseChatLang } from '../validate'
import { buildPresendSystemPrompt, PRESEND_TEMPERATURE, presendJsonSchema } from './presendPrompt'

// POST /api/presend: "Kiểm tra trước khi gửi" (v3.0 W3, F58, blueprint §6 mục 4). Khách dùng được, tốn 1 lượt AI.
// - Khủng hoảng (code bắt): dừng ngay, không gọi AI, không trừ lượt.
// - AI chấm tín hiệu (cùng rubric phiên tập) + soi câu + dự báo + bản sửa; mức tác động do CODE tính bằng
//   resolveTurn ở điểm trung tính 50, không để AI tự phán "nên gửi".
// - AI lỗi hay trả sai dạng: KHÔNG BAO GIỜ 502. Trả phần code soi được (isPartial) và trả lại lượt.

/** Điểm trung tính để đo tác động: giữa thang, tiếp nhận 0.8 như phần lớn ván. */
const NEUTRAL_SCORE = 50
/** Ngưỡng tác động trên delta code tính ở điểm 50 (chat: nhận lỗi cụ thể + thấu hiểu một phần đã ≈ 8). */
export const IMPACT_THRESHOLDS = Object.freeze({ good: 8, risky: -5 })
const FORECAST_MAX = 300
/** "Sound like me": bản sửa dài quá 2 lần bản gốc + 40 ký tự là đã viết lại, không còn là sửa nhẹ (research-global §3). */
const SUGGESTION_LENGTH = Object.freeze({ ratio: 2, slack: 40 })

const CHANNELS: readonly RehearsalChannel[] = ['chat', 'email']
const GOALS: readonly RehearsalGoal[] = ['apology', 'difficult_talk']

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T | null =>
  v === undefined || v === null ? fallback : allowed.includes(v as T) ? (v as T) : null

const chars = (s: string) => [...s].length
const clip = (s: string, max: number) => (chars(s) <= max ? s : [...s].slice(0, max - 1).join('').trimEnd() + '…')

/** Mức tác động do code tính: bị chặn hoặc trừ ≥ 5 là rủi ro; cộng ≥ 8 mà không có câu đỏ là nên gửi. */
export function computeImpact(outcome: Pick<TurnOutcome, 'delta' | 'isBlocked'>, highlights: readonly XRayHighlight[]): PreSendImpact {
  if (outcome.isBlocked || outcome.delta <= IMPACT_THRESHOLDS.risky) return 'risky'
  if (outcome.delta >= IMPACT_THRESHOLDS.good && !highlights.some((h) => h.tone === 'red')) return 'good'
  return 'mixed'
}

const sameText = (a: string, b: string) => a.normalize('NFC').toLowerCase().replace(/\s+/g, '') === b.normalize('NFC').toLowerCase().replace(/\s+/g, '')

/**
 * Bộ lọc "nghe như mình" cho bản sửa của AI: bỏ rỗng, trùng bản gốc, dài quá 2× + 40, nghe như văn mẫu,
 * có dấu hiệu khủng hoảng, trùng nhau; tối đa 2.
 */
export function filterSuggestions(raw: unknown, draft: string, opts: { channel: RehearsalChannel; lang: ChatLang }): string[] {
  if (!Array.isArray(raw)) return []
  const maxLength = SUGGESTION_LENGTH.ratio * chars(draft) + SUGGESTION_LENGTH.slack
  const out: string[] = []
  for (const item of raw) {
    if (out.length >= PRESEND_LIMITS.suggestions) break
    if (typeof item !== 'string') continue
    const s = item.trim()
    if (s === '' || sameText(s, draft) || chars(s) > maxLength) continue
    if (detectRobotic(s, opts).isRobotic || detectCrisis(s)) continue
    if (out.some((o) => sameText(o, s))) continue
    out.push(s)
  }
  return out
}

const FALLBACK_FORECAST: Readonly<Record<ChatLang, Record<PreSendImpact, string>>> = Object.freeze({
  vi: {
    good: 'Người nhận nhiều khả năng thấy bạn chân thành và rõ ràng.',
    mixed: 'Người nhận có thể dịu đi, nhưng vài câu dễ làm họ khựng lại.',
    risky: 'Người nhận dễ thấy bị coi nhẹ hoặc bị đổ lỗi, chuyện có thể căng hơn.',
  },
  en: {
    good: 'They will most likely read this as sincere and clear.',
    mixed: 'They may soften, but a few lines could make them pause.',
    risky: 'They may feel dismissed or blamed, and things could get tenser.',
  },
})

const withoutWish = (codes: readonly ReasonCode[]) => codes.filter((c) => c !== 'SECRET_WISH_HIT')

export interface PresendDeps extends AdmitDeps {
  llm: Llm
}

export function createPresendRoutes(deps: PresendDeps): Router {
  const { llm } = deps
  const { admit, refund } = createAdmit(deps)
  const router = Router()

  router.post('/', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if (chars(text) < PRESEND_LIMITS.minText || chars(text) > PRESEND_LIMITS.text) {
      return sendError(res, 400, `Dán tin nháp từ ${PRESEND_LIMITS.minText} tới ${PRESEND_LIMITS.text} ký tự nhé`)
    }
    if (body.context !== undefined && body.context !== null && typeof body.context !== 'string') {
      return sendError(res, 400, 'context phải là chữ')
    }
    const context = typeof body.context === 'string' ? body.context.trim() : ''
    if (chars(context) > PRESEND_LIMITS.context) return sendError(res, 400, `Mô tả người nhận tối đa ${PRESEND_LIMITS.context} ký tự`)
    const channel = oneOf(body.channel, CHANNELS, 'chat')
    if (!channel) return sendError(res, 400, 'channel không hợp lệ')
    const goalType = oneOf(body.goalType, GOALS, 'apology')
    if (!goalType) return sendError(res, 400, 'goalType không hợp lệ')
    const langResult = parseChatLang(body.chatLang)
    if (!langResult.ok) return sendError(res, 400, langResult.error)
    const lang = langResult.value

    const safety = (kind: CrisisKind) => {
      const response: PreSendResponse = {
        impact: 'risky',
        forecast: '',
        reasonCodes: ['SAFETY_CRISIS'],
        highlights: [],
        suggestions: [],
        isPartial: false,
        safety: buildSafetyNotice(kind, lang),
      }
      res.json(response)
    }

    // 1. Lớp code: câu rõ nghĩa thì dừng ngay, không gửi nội dung này cho AI, không trừ lượt.
    const crisis = detectCrisis(text)
    if (crisis) return safety(crisis)

    if (!admit(req, res, 'turns')) return

    const isRobotic = detectRobotic(text, { channel, lang }).isRobotic
    const emptyRubric: RubricSignals =
      goalType === 'apology' ? { goalType, signals: NO_APOLOGY_SIGNALS } : { goalType, signals: NO_DIFFICULT_TALK_SIGNALS }
    const judge = (rubric: RubricSignals) =>
      resolveTurn({
        rubric,
        difficulty: 'medium',
        score: NEUTRAL_SCORE,
        turnsUsed: 0,
        mode: 'unlimited',
        patience: null,
        secretWishClaimed: true, // không ai biết điều thầm mong của người thật: không cho cộng
        safetyCrisis: false,
        channel,
        codeChecks: { isRobotic },
      })

    // 2. AI chấm + soi câu + dự báo + bản sửa. Lỗi hay sai dạng thì xuống phần code tự soi.
    let raw: string | null = null
    try {
      raw = await llm.generateJson({
        system: buildPresendSystemPrompt({ lang, goalType, channel, context }),
        history: [],
        message: text,
        jsonSchema: presendJsonSchema(goalType),
        temperature: PRESEND_TEMPERATURE,
      })
    } catch (err) {
      console.error('[presend] LLM lỗi:', (err as Error).message)
    }
    const data = raw === null ? null : parseObject(raw)
    const judged = raw === null ? null : parseV3Turn(raw, goalType, 'judge')
    if (judged?.safety) {
      refund(req)
      return safety(judged.safety)
    }
    // JSON hợp lệ mà thiếu signals (sai dạng) cũng coi là AI lỗi, không chấm bằng giá trị mặc định (common_errors.md).
    const parsed = data && typeof data.signals === 'object' && data.signals !== null && !Array.isArray(data.signals) ? judged : null

    if (!parsed || !data) {
      if (raw !== null) console.error('[presend] output hỏng:', raw.slice(0, 200))
      refund(req) // AI lỗi không tính lượt (như dossierRoutes)
      const highlights = buildXRay(text, [], { lang, channel })
      const outcome = judge(emptyRubric)
      const impact: PreSendImpact = outcome.delta <= IMPACT_THRESHOLDS.risky || highlights.some((h) => h.tone === 'red') ? 'risky' : 'mixed'
      const response: PreSendResponse = {
        impact,
        forecast: FALLBACK_FORECAST[lang][impact],
        reasonCodes: withoutWish(outcome.reasonCodes),
        highlights,
        suggestions: [],
        isPartial: true,
      }
      return void res.json(response)
    }

    // 3. Code kiểm bằng chứng, soi câu, tính tác động.
    const { rubric } = applyEvidence(parsed, text)
    const outcome = judge(rubric)
    const highlights = buildXRay(text, parsed.highlights, { lang, channel })
    const impact = computeImpact(outcome, highlights)
    const aiForecast = typeof data.forecast === 'string' ? data.forecast.trim().replace(/\s+/g, ' ') : ''
    const response: PreSendResponse = {
      impact,
      forecast: aiForecast ? clip(aiForecast, FORECAST_MAX) : FALLBACK_FORECAST[lang][impact],
      reasonCodes: withoutWish(outcome.reasonCodes),
      highlights,
      suggestions: filterSuggestions(data.suggestions, text, { channel, lang }),
      isPartial: false,
    }
    res.json(response)
  })

  return router
}
