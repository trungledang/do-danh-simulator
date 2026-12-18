import { describe, expect, it } from 'vitest'
import { hashWindow, rehearsalSecretFromEnv, signToken, TOKEN_TTL_MS, verifyToken, type RehearsalTokenState } from './token'

const SECRET = Buffer.from('k'.repeat(32))
const NOW = 1_800_000_000_000
const state: RehearsalTokenState = {
  v: 1,
  scenarioId: 'me-diem-thap',
  chatLang: 'vi',
  goalType: 'apology',
  mode: 'ranked',
  difficulty: 'medium',
  score: 30,
  patience: 10,
  turnIndex: 0,
  secretWishClaimed: false,
  status: 'playing',
  summary: null,
  windowHash: hashWindow([{ role: 'partner', text: 'Con giải thích đi.' }]),
  exp: NOW + TOKEN_TTL_MS,
}

describe('token phiên tập của khách', () => {
  it('ký rồi đọc lại được đúng trạng thái', () => {
    expect(verifyToken(signToken(state, SECRET), SECRET, NOW)).toEqual(state)
  })

  it('sửa một byte trong token thì không giải được, bị từ chối', () => {
    const [iv, data, tag] = signToken(state, SECRET).split('.')
    const bytes = Buffer.from(data, 'base64url')
    bytes[0] ^= 1
    expect(verifyToken(`${iv}.${bytes.toString('base64url')}.${tag}`, SECRET, NOW)).toBeNull()
  })

  it('token được mã hoá: không đọc được điều thầm mong của nhân vật gửi kèm (W2)', () => {
    const character = { name: 'Lan', likes: [], dislikes: [], commStyle: 'mixed' as const, reasonDifficulty: 'medium' as const, hideSecretWish: true, chatLang: 'vi' as const, secretWish: 'muốn được nhắn trước' }
    const token = signToken({ ...state, character }, SECRET)
    const raw = token.split('.').map((p) => Buffer.from(p, 'base64url').toString('utf8')).join('')
    expect(raw).not.toContain('nhắn trước')
    expect(verifyToken(token, SECRET, NOW)?.character?.secretWish).toBe('muốn được nhắn trước')
  })

  it('khoá khác, hết hạn, rác hay quá dài đều bị từ chối', () => {
    const token = signToken(state, SECRET)
    expect(verifyToken(token, Buffer.from('z'.repeat(32)), NOW)).toBeNull()
    expect(verifyToken(token, SECRET, NOW + TOKEN_TTL_MS + 1)).toBeNull()
    expect(verifyToken('không phải token', SECRET, NOW)).toBeNull()
    expect(verifyToken(42, SECRET, NOW)).toBeNull()
    expect(verifyToken('a'.repeat(17000), SECRET, NOW)).toBeNull()
  })

  it('hashWindow đổi khi đổi một chữ hoặc đổi vai', () => {
    const a = hashWindow([{ role: 'user', text: 'xin lỗi' }])
    expect(hashWindow([{ role: 'user', text: 'xin lỗi!' }])).not.toBe(a)
    expect(hashWindow([{ role: 'partner', text: 'xin lỗi' }])).not.toBe(a)
  })

  it('REHEARSAL_SECRET ngắn hơn 32 ký tự thì tự sinh khoá ngẫu nhiên', () => {
    expect(rehearsalSecretFromEnv({ REHEARSAL_SECRET: 'ngắn' })).toHaveLength(32)
    expect(rehearsalSecretFromEnv({ REHEARSAL_SECRET: 's'.repeat(40) }).toString()).toBe('s'.repeat(40))
  })
})
