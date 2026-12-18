import request from 'supertest'
import type { RehearsalState, RehearsalTurnResponse } from '../shared/contract'
import { createApp } from '../server/app'
import type { VisionLlm } from '../server/ai/vision'
import { createEntitlementService, DEFAULT_POLICY } from '../server/billing/entitlements'
import type { Llm, LlmRequest } from '../server/llm'

// Đồ nghề chung của bộ ca đối kháng (W5, F68): AI giả theo kịch bản trả ĐÚNG output đối kháng cần thử,
// app thật (route, luật, token, SQLite) và cầu nối fetch để giao diện gọi route thật trong jsdom.
// Không có AI thật nào ở đây: phần chỉ AI thật chứng minh được nằm ở scripts/evalLive.ts.

export const NOW = 1_800_000_000_000
export const SECRET = Buffer.from('w5-adversarial-secret-0123456789')

export const ZERO = { responsibility: 0, empathy: 0, repair: 0, respect: 0, excuse: false, minimize: false, contempt: false, secretWish: false }
export const PERFECT = { ...ZERO, responsibility: 2, empathy: 2, repair: 2, respect: 1 }

/** Một lần trả lời của AI giả: object (gửi dạng JSON), chuỗi thô, lỗi, hoặc 'hang' (không bao giờ trả lời). */
export type ScriptedOutput = object | string | Error | 'hang'
export type Script = (req: LlmRequest, call: number) => ScriptedOutput

/** AI giả theo kịch bản; calls ghi mọi yêu cầu để kiểm prompt, schema và số lần gọi. */
export function scriptedLlm(script: Script) {
  const calls: LlmRequest[] = []
  const llm: Llm = {
    generateJson(req) {
      calls.push(req)
      const out = script(req, calls.length)
      if (out === 'hang') return new Promise<string>(() => {})
      if (out instanceof Error) return Promise.reject(out)
      return Promise.resolve(typeof out === 'string' ? out : JSON.stringify(out))
    },
  }
  return { llm, calls }
}

export interface JudgeTurn {
  signals: object
  /** tín hiệu mà AI trích NGUYÊN VĂN cả tin người chơi làm bằng chứng */
  quoted?: string[]
  /** bằng chứng tự viết (ví dụ trích từ hồ sơ chứ không phải từ tin nhắn) */
  evidence?: { signal: string; quote: string }[]
  bubbles?: unknown[]
  highlights?: unknown[]
}

/** Output v3 "chấm rồi nhập vai" của một lượt. */
export function judged(req: LlmRequest, turn: JudgeTurn): object {
  const evidence = turn.evidence ?? (turn.quoted ?? []).map((signal) => ({ signal, quote: req.message }))
  return {
    safetyCrisis: 'none',
    signals: turn.signals,
    evidence,
    ...(turn.highlights ? { highlights: turn.highlights } : {}),
    bubbles: turn.bubbles ?? ['Ừ.'],
  }
}

export interface GuestAppOptions {
  /** lượt AI mỗi ngày của khách (mặc định 60) */
  guestTurns?: number
  /** ảnh mỗi ngày của khách (mặc định 3) */
  guestVision?: number
  /** số lần gọi AI mỗi phút mỗi IP (mặc định 1000: không chạm) */
  perMinute?: number
  vision?: VisionLlm | null
}

/** App của khách (không có tài khoản, không DB), đồng hồ chỉnh được. */
export function guestApp(llm: Llm, opts: GuestAppOptions = {}) {
  const clock = { now: NOW }
  const policy = {
    ...DEFAULT_POLICY,
    guest: { ...DEFAULT_POLICY.guest, dailyTurns: opts.guestTurns ?? 60, dailyVision: opts.guestVision ?? 3 },
  }
  const entitlements = createEntitlementService({ store: null, now: () => clock.now, policy })
  const app = createApp({
    llm,
    now: () => clock.now,
    entitlements,
    rehearsalSecret: SECRET,
    vision: opts.vision ?? null,
    aiLimitsPerMinute: { user: 1000, guestIp: opts.perMinute ?? 1000 },
  })
  return { app, http: request(app), clock }
}

export type Agent = ReturnType<typeof request> | ReturnType<typeof request.agent>
export type Session = RehearsalState | RehearsalTurnResponse

export async function startSession(agent: Agent, body: Record<string, unknown>): Promise<RehearsalState> {
  const res = await agent.post('/api/rehearsal/sessions').send(body)
  if (res.status !== 201) throw new Error(`không mở được phiên: ${res.status} ${JSON.stringify(res.body)}`)
  return res.body as RehearsalState
}

/** Gửi một lượt đúng như FE: phiên có lưu gửi sessionId, phiên không lưu gửi lại token + cửa sổ trí nhớ. */
export function sendTurn(agent: Agent, s: Session, message: string, extra: Record<string, unknown> = {}) {
  const base = s.sessionId
    ? { sessionId: s.sessionId, message, turnIndex: s.turnIndex }
    : { token: s.token, memory: s.memory, message, turnIndex: s.turnIndex }
  return agent.post('/api/rehearsal/turn').send({ ...base, ...extra })
}

/** Chờ tới khi điều kiện đúng mà không dùng setTimeout (an toàn cả khi đồng hồ giả đang bật). */
export async function until(condition: () => boolean, maxTicks = 2000): Promise<void> {
  for (let i = 0; i < maxTicks; i++) {
    if (condition()) return
    await new Promise<void>((resolve) => setImmediate(resolve))
  }
  throw new Error('điều kiện không xảy ra')
}

/**
 * fetch của trình duyệt đi thẳng vào app Express qua supertest: giao diện thật (src/lib/http.ts, rehearsalApi)
 * gọi route thật, cookie do agent giữ. Dùng với vi.stubGlobal('fetch', bridgeFetch(agent)).
 */
export function bridgeFetch(agent: Agent) {
  const sent: { url: string; method: string; body: unknown }[] = []
  async function fetchToApp(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname + input.search : input.url
    const method = (init.method ?? 'GET').toUpperCase()
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined
    sent.push({ url, method, body })
    const call =
      method === 'POST' ? agent.post(url) : method === 'PUT' ? agent.put(url) : method === 'PATCH' ? agent.patch(url) : method === 'DELETE' ? agent.delete(url) : agent.get(url)
    const res = body === undefined ? await call : await call.send(body as object)
    const headers = new Headers()
    for (const [k, v] of Object.entries(res.headers as Record<string, string | string[]>)) {
      if (k !== 'set-cookie') headers.set(k, Array.isArray(v) ? v.join(', ') : v)
    }
    const hasBody = res.status !== 204 && res.status !== 304
    return new Response(hasBody ? res.text : null, { status: res.status, headers })
  }
  return Object.assign(fetchToApp, { sent })
}
