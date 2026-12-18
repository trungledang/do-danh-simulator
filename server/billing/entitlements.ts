import type { Plan, QuotaKind, Store } from '../store'

// EntitlementService (v3.0 W0, blueprint §6.7): MỌI giới hạn theo gói (khách, free, pro) nằm ở đây.
// Route chỉ hỏi "được không?" rồi làm theo, không tự so con số. Đổi giá hay hạn mức không phải sửa logic game hay UI.
//
// Hai lớp giới hạn khác nhau, đừng nhầm:
// - rateLimiter.ts: chống spam theo PHÚT (giữ nguyên từ v2).
// - file này: hạn mức theo NGÀY và tính năng theo gói (để mở bản trả phí).

export type Tier = 'guest' | Plan

export const FEATURES = [
  'unlimitedMode', // chế độ tự do không giới hạn lượt (W1)
  'screenshotImport', // 7A nhập ảnh chụp (W2)
  'counterfactualFork', // 7B rẽ nhánh (W2)
  'emailMode', // kênh email + X-Ray (W3)
  'preSendCheck', // kiểm tra tin nháp trước khi gửi (W3)
  'autopsy', // mổ xẻ sau ván (W4)
  'dualModelJudge', // Judge và Actor tách hai model (chỉ pro)
  'byok', // tự mang API key (chỉ pro)
] as const
export type Feature = (typeof FEATURES)[number]

export interface TierPolicy {
  /** lượt gọi AI mỗi ngày; null = không giới hạn theo ngày (vẫn chịu rateLimiter theo phút) */
  dailyTurns: number | null
  /** số ảnh gửi Vision mỗi ngày */
  dailyVision: number | null
  /** tính năng chỉ bật khi BILLING_ENFORCED=true; công tắc tắt thì mọi gói đều có (trừ PRO_ONLY) */
  features: readonly Feature[]
}

const CORE: readonly Feature[] = ['unlimitedMode', 'screenshotImport', 'counterfactualFork', 'emailMode', 'preSendCheck', 'autopsy']
// Hai tính năng này gắn với tiền và khoá API thật, nên công tắc tắt cũng không mở cho gói khác.
const PRO_ONLY: readonly Feature[] = ['dualModelJudge', 'byok']

// Con số khởi đầu, đổi bằng biến môi trường (xem createEntitlementServiceFromEnv). Ghi lý do trong DECISIONS.md.
export const DEFAULT_POLICY: Readonly<Record<Tier, TierPolicy>> = Object.freeze({
  guest: { dailyTurns: 60, dailyVision: 3, features: ['counterfactualFork', 'preSendCheck'] },
  free: { dailyTurns: 200, dailyVision: 10, features: CORE },
  pro: { dailyTurns: null, dailyVision: 100, features: [...CORE, ...PRO_ONLY] },
})

export interface Entitlements {
  tier: Tier
  byokEnabled: boolean
  features: readonly Feature[]
}

export interface QuotaDecision {
  isAllowed: boolean
  /** còn bao nhiêu lượt hôm nay; null = không giới hạn */
  remaining: number | null
  /** chỉ có nghĩa khi bị từ chối: gửi kèm header Retry-After */
  retryAfterSeconds: number
}

/** Ai đang dùng: người đã đăng nhập theo userId, khách theo IP */
export type Subject = { userId: string } | { guestIp: string }

export interface EntitlementService {
  resolve(userId: string | null): Entitlements
  can(ent: Entitlements, feature: Feature): boolean
  /** Trừ 1 lượt. Bị từ chối thì không trừ gì */
  consume(subject: Subject, kind: QuotaKind): QuotaDecision
  /** AI lỗi thì trả lại lượt vừa trừ (blueprint ca 14) */
  refund(subject: Subject, kind: QuotaKind): void
}

const DAY_MS = 24 * 60 * 60_000
// Người dùng chính ở Việt Nam: hạn mức làm mới lúc 0h giờ Việt Nam (UTC+7, không có giờ mùa hè).
const VN_OFFSET_MS = 7 * 60 * 60_000

export function nextVietnamMidnight(now: number): number {
  return Math.floor((now + VN_OFFSET_MS) / DAY_MS) * DAY_MS + DAY_MS - VN_OFFSET_MS
}

export interface EntitlementDeps {
  /** null = tắt tài khoản: ai cũng là khách */
  store: Store | null
  now?: () => number
  policy?: Readonly<Record<Tier, TierPolicy>>
  /** false (mặc định) = chưa thu phí: mọi gói đều có các tính năng cốt lõi, chỉ còn hạn mức */
  isBillingEnforced?: boolean
}

export function createEntitlementService(deps: EntitlementDeps): EntitlementService {
  const { store, now = Date.now, policy = DEFAULT_POLICY, isBillingEnforced = false } = deps
  // Khách không có dòng DB: đếm theo IP trong RAM (khởi động lại server thì đếm lại, chấp nhận được cho khách).
  const guestUsage = new Map<string, { turns: number; vision: number; resetAt: number }>()

  const limitOf = (tier: Tier, kind: QuotaKind) => (kind === 'turns' ? policy[tier].dailyTurns : policy[tier].dailyVision)

  function resolve(userId: string | null): Entitlements {
    if (!userId || !store) return { tier: 'guest', byokEnabled: false, features: featuresFor('guest') }
    const row = store.getEntitlement(userId)
    const tier: Tier = row?.plan ?? 'free'
    return { tier, byokEnabled: tier === 'pro' && (row?.byokEnabled ?? false), features: featuresFor(tier) }
  }

  function featuresFor(tier: Tier): readonly Feature[] {
    if (isBillingEnforced) return Object.freeze([...policy[tier].features])
    return Object.freeze([...CORE, ...policy[tier].features.filter((f) => PRO_ONLY.includes(f))])
  }

  function decide(isAllowed: boolean, used: number, limit: number | null, resetAt: number, at: number): QuotaDecision {
    return {
      isAllowed,
      remaining: limit === null ? null : Math.max(0, limit - used),
      retryAfterSeconds: isAllowed ? 0 : Math.max(1, Math.ceil((resetAt - at) / 1000)),
    }
  }

  function consumeGuest(ip: string, kind: QuotaKind): QuotaDecision {
    const at = now()
    const limit = limitOf('guest', kind)
    let usage = guestUsage.get(ip)
    if (!usage || usage.resetAt <= at) {
      usage = { turns: 0, vision: 0, resetAt: nextVietnamMidnight(at) }
      guestUsage.set(ip, usage)
      if (guestUsage.size > 10_000) sweepGuests(at)
    }
    const isAllowed = limit === null || usage[kind] < limit
    if (isAllowed) usage[kind] += 1
    return decide(isAllowed, usage[kind], limit, usage.resetAt, at)
  }

  function sweepGuests(at: number) {
    for (const [ip, u] of guestUsage) if (u.resetAt <= at) guestUsage.delete(ip)
  }

  return {
    resolve,
    can: (ent, feature) => ent.features.includes(feature),
    consume(subject, kind) {
      if ('guestIp' in subject || !store) return consumeGuest('guestIp' in subject ? subject.guestIp : '', kind)
      const at = now()
      const { tier } = resolve(subject.userId)
      const limit = limitOf(tier, kind)
      const r = store.consumeQuota(subject.userId, kind, limit, at, nextVietnamMidnight(at))
      return decide(r.isAllowed, r.used, limit, r.resetAt, at)
    },
    refund(subject, kind) {
      if ('userId' in subject && store) return store.refundQuota(subject.userId, kind)
      const usage = guestUsage.get('guestIp' in subject ? subject.guestIp : '')
      if (usage) usage[kind] = Math.max(0, usage[kind] - 1)
    },
  }
}

const readLimit = (v: string | undefined, fallback: number | null): number | null => {
  if (v === undefined || v.trim() === '') return fallback
  if (v.trim().toLowerCase() === 'unlimited') return null
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 ? n : fallback
}

/** QUOTA_<TIER>_TURNS / QUOTA_<TIER>_VISION ghi đè con số; 'unlimited' = không giới hạn. BILLING_ENFORCED=true bật thu phí. */
export function createEntitlementServiceFromEnv(
  store: Store | null,
  env: Record<string, string | undefined> = process.env,
  now?: () => number,
): EntitlementService {
  const policy = Object.fromEntries(
    (Object.keys(DEFAULT_POLICY) as Tier[]).map((tier) => {
      const base = DEFAULT_POLICY[tier]
      const key = tier.toUpperCase()
      return [
        tier,
        {
          ...base,
          dailyTurns: readLimit(env[`QUOTA_${key}_TURNS`], base.dailyTurns),
          dailyVision: readLimit(env[`QUOTA_${key}_VISION`], base.dailyVision),
        },
      ]
    }),
  ) as Record<Tier, TierPolicy>
  return createEntitlementService({ store, now, policy, isBillingEnforced: env.BILLING_ENFORCED === 'true' })
}
