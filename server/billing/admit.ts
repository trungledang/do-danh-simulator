import type { Request, Response } from 'express'
import type { ApiError } from '../../shared/contract'
import type { AccountContext } from '../account/context'
import type { SiteGuard } from '../demo/siteGuard'
import type { RateLimiter } from '../rateLimiter'
import type { QuotaKind } from '../store'
import type { EntitlementService, Subject } from './entitlements'

// Cổng chung cho mọi route gọi AI (phiên tập, tạo nhanh hồ sơ, nhập ảnh): chống spam theo phút rồi hạn mức theo ngày.

/** Bộ đếm dùng chung cho mọi route gọi AI. site (F79) = ngân sách cả trang của bản dùng thử; thiếu = không giới hạn. */
export interface AiLimiters {
  aiByUser: RateLimiter
  aiByGuestIp: RateLimiter
  site?: SiteGuard
}

export interface AdmitDeps {
  account: AccountContext | null
  entitlements: EntitlementService
  limits: AiLimiters
}

const LIMIT_TEXT: Record<QuotaKind, string> = {
  turns: 'Hôm nay bạn đã tập hết lượt, mai quay lại nhé',
  vision: 'Hôm nay bạn đã dùng hết lượt đọc ảnh, dán chữ vào thay nhé',
}

export function createAdmit({ account, entitlements, limits }: AdmitDeps) {
  const userOf = (req: Request) => account?.sessions.findUser(req) ?? null
  const subjectOf = (req: Request): Subject => {
    const user = userOf(req)
    return user ? { userId: user.id } : { guestIp: req.ip ?? '' }
  }
  const tooMany = (res: Response, seconds: number, error: string, extra: Record<string, unknown> = {}) => {
    res.set('Retry-After', String(seconds))
    const body: ApiError & Record<string, unknown> = { error, retryAfterSeconds: seconds, ...extra }
    res.status(429).json(body)
  }
  function checkMinute(req: Request, res: Response, extra: Record<string, unknown> = {}): boolean {
    const user = userOf(req)
    const minute = user ? limits.aiByUser.hit(user.id) : limits.aiByGuestIp.hit(req.ip ?? '')
    if (!minute.isAllowed) {
      tooMany(res, minute.retryAfterSeconds, `Bạn nhắn nhanh quá, chờ ${minute.retryAfterSeconds} giây nhé`, extra)
      return false
    }
    // F79: ngân sách chung của cả trang đứng sau giới hạn theo phút, để người spam không tiêu ngân sách của người khác.
    const site = limits.site?.admit()
    if (site && !site.isAllowed) {
      tooMany(res, site.retryAfterSeconds, site.error, extra)
      return false
    }
    return true
  }
  /** false = đã tự trả 429. kind là loại hạn mức ngày bị trừ (mặc định lượt AI). */
  function admit(req: Request, res: Response, kind: QuotaKind = 'turns', extra: Record<string, unknown> = {}): boolean {
    if (!checkMinute(req, res, extra)) return false
    const day = entitlements.consume(subjectOf(req), kind)
    if (!day.isAllowed) {
      limits.site?.refund() // không gọi AI thì trả lại ngân sách chung
      tooMany(res, day.retryAfterSeconds, LIMIT_TEXT[kind], extra)
      return false
    }
    return true
  }
  const refund = (req: Request, kind: QuotaKind = 'turns') => {
    entitlements.refund(subjectOf(req), kind)
    limits.site?.refund()
  }
  return { userOf, subjectOf, admit, refund, checkMinute }
}
