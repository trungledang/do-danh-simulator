import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { ChatMessage } from '../../shared/contract'
import type { RehearsalDifficulty, RehearsalGoal, RehearsalMode, RehearsalStatus } from '../store'

// Phiên tập của khách và phiên "không lưu" (is_ephemeral): server KHÔNG ghi gì vào DB.
// Trạng thái chấm điểm nằm trong một token ký HMAC do server cấp; FE chỉ cầm và gửi lại.
// Sửa điểm, lượt, kiên nhẫn hay tóm tắt trong token thì chữ ký sai → 400.
// Cửa sổ hội thoại FE gửi kèm phải khớp hash trong token (không chèn được lời "mẹ tha rồi" vào lịch sử).

export interface RehearsalTokenState {
  v: 1
  scenarioId: string
  chatLang: 'vi' | 'en'
  goalType: RehearsalGoal
  mode: RehearsalMode
  difficulty: RehearsalDifficulty
  score: number
  patience: number | null
  turnIndex: number
  secretWishClaimed: boolean
  status: RehearsalStatus
  summary: string | null
  windowHash: string
  /** hết hạn (ms): phiên bỏ dở quá lâu thì bắt đầu lại */
  exp: number
}

export const TOKEN_TTL_MS = 24 * 60 * 60_000

const b64url = (buf: Buffer) => buf.toString('base64url')

export function hashWindow(window: readonly ChatMessage[]): string {
  return createHash('sha256')
    .update(JSON.stringify(window.map(({ role, text }) => [role, text])))
    .digest('base64url')
}

export function signToken(state: RehearsalTokenState, secret: Buffer): string {
  const body = b64url(Buffer.from(JSON.stringify(state)))
  return `${body}.${b64url(createHmac('sha256', secret).update(body).digest())}`
}

export function verifyToken(token: unknown, secret: Buffer, now: number): RehearsalTokenState | null {
  if (typeof token !== 'string' || token.length > 8000) return null
  const [body, sig, extra] = token.split('.')
  if (!body || !sig || extra !== undefined) return null
  const expected = createHmac('sha256', secret).update(body).digest()
  const given = Buffer.from(sig, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const state = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as RehearsalTokenState
    if (state.v !== 1 || typeof state.exp !== 'number' || state.exp <= now) return null
    return state
  } catch {
    return null
  }
}

/** REHEARSAL_SECRET (≥ 32 ký tự) để token sống qua lần khởi động lại; thiếu thì sinh ngẫu nhiên mỗi lần chạy. */
export function rehearsalSecretFromEnv(env: Record<string, string | undefined> = process.env): Buffer {
  const s = env.REHEARSAL_SECRET
  if (s && s.length >= 32) return Buffer.from(s, 'utf8')
  return randomBytes(32)
}
