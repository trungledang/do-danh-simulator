import type { Request, Response } from 'express'
import type { ApiError } from '../../shared/contract'
import { createRateLimiter, type RateLimiter } from '../rateLimiter'
import type { Store, User } from '../store'
import type { Mailer } from './mailer'
import { createSessionManager, type SessionManager } from './session'

const MINUTE_MS = 60_000

// Những thứ mọi route tài khoản cùng cần.
export interface AccountContext {
  store: Store
  mailer: Mailer
  now: () => number
  sessions: SessionManager
  limits: {
    loginByAccount: RateLimiter
    loginByIp: RateLimiter
    mailByAddress: RateLimiter
    mailByIp: RateLimiter
  }
}

export function createAccountContext(deps: {
  store: Store
  mailer: Mailer
  now: () => number
  isSecure: boolean
}): AccountContext {
  const { store, mailer, now } = deps
  return {
    store,
    mailer,
    now,
    sessions: createSessionManager(deps),
    limits: {
      loginByAccount: createRateLimiter({ max: 5, windowMs: 15 * MINUTE_MS, now }),
      // Rộng hơn nhiều: cả lớp học có thể dùng chung một IP
      loginByIp: createRateLimiter({ max: 100, windowMs: 15 * MINUTE_MS, now }),
      mailByAddress: createRateLimiter({ max: 5, windowMs: 60 * MINUTE_MS, now }),
      mailByIp: createRateLimiter({ max: 60, windowMs: 60 * MINUTE_MS, now }),
    },
  }
}

export const sendInvalid = (res: Response, error: string, field?: ApiError['field']) => {
  const body: ApiError = { error, field }
  res.status(400).json(body)
}

export const sendTooMany = (res: Response, retryAfterSeconds: number) => {
  const minutes = Math.ceil(retryAfterSeconds / 60)
  const wait = retryAfterSeconds < 60 ? `${retryAfterSeconds} giây` : `${minutes} phút`
  const body: ApiError = { error: `Bạn thử quá nhiều lần, chờ ${wait} rồi thử lại`, retryAfterSeconds }
  res.status(429).set('Retry-After', String(retryAfterSeconds)).json(body)
}

/** Trả người chơi đang đăng nhập, hoặc tự trả 401 và null. */
export function requireUser(ctx: AccountContext, req: Request, res: Response): User | null {
  const user = ctx.sessions.findUser(req)
  if (!user) {
    const body: ApiError = { error: 'Phiên đăng nhập đã hết hạn, đăng nhập lại nhé' }
    res.status(401).json(body)
  }
  return user
}
