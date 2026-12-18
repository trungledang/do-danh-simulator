import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import type { ChatMessage, DossierInput } from '../../shared/contract'
import type { RehearsalChannel, RehearsalDifficulty, RehearsalGoal, RehearsalMode, RehearsalStatus } from '../store'

// Phiên tập của khách và phiên "không lưu" (is_ephemeral): server KHÔNG ghi gì vào DB.
// Trạng thái chấm điểm nằm trong một token do server cấp; FE chỉ cầm và gửi lại.
// W2: token MÃ HOÁ AES-256-GCM (trước là chỉ ký HMAC) vì giờ chứa nhân vật gửi kèm, có thể có điều thầm mong đang ẩn.
// GCM vừa giấu nội dung vừa có thẻ xác thực: sửa một byte là không giải được → 400.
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
  /** W2: nhân vật gửi kèm (tạo nhanh, nhập ảnh); server không lưu nên mang theo trong token */
  character?: DossierInput
  /** W2: hồ sơ gốc khi người đã đăng nhập tập hồ sơ của mình ở chế độ không lưu */
  dossierId?: string
  /** W3: kênh tập. Không có (token cấp trước W3) = 'chat' */
  channel?: RehearsalChannel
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

const MAX_TOKEN_LENGTH = 16_000
// Khoá mã hoá tách khỏi bí mật gốc để bí mật gốc có thể dùng cho việc khác mà không lộ khoá.
const encKey = (secret: Buffer) => createHmac('sha256', secret).update('rehearsal-token-v2').digest()

export function signToken(state: RehearsalTokenState, secret: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encKey(secret), iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(state), 'utf8'), cipher.final()])
  return [iv, data, cipher.getAuthTag()].map(b64url).join('.')
}

export function verifyToken(token: unknown, secret: Buffer, now: number): RehearsalTokenState | null {
  if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [iv, data, tag] = parts.map((p) => Buffer.from(p, 'base64url'))
  if (iv.length !== 12 || tag.length !== 16) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', encKey(secret), iv)
    decipher.setAuthTag(tag)
    const json = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
    const state = JSON.parse(json) as RehearsalTokenState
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
