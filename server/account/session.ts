import { createHash, randomBytes } from 'node:crypto'
import type { CookieOptions, Request, Response } from 'express'
import { ACCOUNT, type Me } from '../../shared/contract'
import type { Store, User } from '../store'

const COOKIE_NAME = 'sid'

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

function readToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=')
    if (name === COOKIE_NAME && value) return value
  }
  return null
}

export interface SessionManager {
  /** Đăng nhập: tạo phiên mới và gắn cookie */
  start(res: Response, userId: string): void
  /** Đăng xuất thiết bị này */
  end(req: Request, res: Response): void
  /** Đăng xuất mọi thiết bị khác, giữ thiết bị này */
  endOthers(req: Request, userId: string): void
  /** null = khách, hoặc phiên đã hết hạn */
  findUser(req: Request): User | null
}

export function createSessionManager(deps: { store: Store; now: () => number; isSecure: boolean }): SessionManager {
  const { store, now } = deps
  // HttpOnly: JavaScript không đọc được. SameSite=Lax: trang khác không gửi POST kèm cookie được (chống CSRF).
  const cookieOptions: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: deps.isSecure, path: '/' }

  return {
    start(res, userId) {
      const token = randomBytes(32).toString('base64url')
      const at = now()
      store.createSession(hashToken(token), userId, at, at + ACCOUNT.SESSION_TTL_MS) // DB chỉ giữ bản băm
      res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ACCOUNT.SESSION_TTL_MS })
    },
    end(req, res) {
      const token = readToken(req)
      if (token) store.deleteSession(hashToken(token))
      res.clearCookie(COOKIE_NAME, cookieOptions)
    },
    endOthers(req, userId) {
      const token = readToken(req)
      store.deleteUserSessions(userId, token ? hashToken(token) : undefined)
    },
    findUser(req) {
      const token = readToken(req)
      return token ? store.findSessionUser(hashToken(token), now()) : null
    },
  }
}

// Chỉ những trường này được ra khỏi server, không bao giờ trả cả User (có passwordHash).
export const toMe = (u: User): Me => ({ displayName: u.displayName, avatar: u.avatar, email: u.email, hasGoogle: u.googleSub !== null })
