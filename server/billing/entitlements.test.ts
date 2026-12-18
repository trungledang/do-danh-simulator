import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSqliteStore, type Store } from '../store'
import {
  createEntitlementService,
  createEntitlementServiceFromEnv,
  DEFAULT_POLICY,
  nextVietnamMidnight,
  type TierPolicy,
} from './entitlements'

const ban = { email: 'ban@example.com', displayName: 'Phở Bò', avatar: '🍜', passwordHash: 'h1' } as const
// 2027-01-15 10:00 giờ Việt Nam = 03:00 UTC
const T0 = Date.UTC(2027, 0, 15, 3, 0, 0)
const SMALL: Record<'guest' | 'free' | 'pro', TierPolicy> = {
  guest: { dailyTurns: 2, dailyVision: 0, features: ['preSendCheck'] },
  free: { dailyTurns: 3, dailyVision: 1, features: ['emailMode', 'autopsy'] },
  pro: { dailyTurns: null, dailyVision: 5, features: ['emailMode', 'autopsy', 'dualModelJudge', 'byok'] },
}

describe('nextVietnamMidnight', () => {
  it('10h sáng giờ VN thì mốc là 0h hôm sau giờ VN (17h UTC hôm nay)', () => {
    expect(nextVietnamMidnight(T0)).toBe(Date.UTC(2027, 0, 15, 17, 0, 0))
  })
  it('đúng 0h giờ VN thì mốc là 0h ngày kế tiếp, không phải chính nó', () => {
    const midnight = Date.UTC(2027, 0, 15, 17, 0, 0)
    expect(nextVietnamMidnight(midnight)).toBe(midnight + 24 * 60 * 60_000)
  })
})

describe('EntitlementService', () => {
  let store: Store
  let userId: string
  let now: number
  beforeEach(() => {
    store = createSqliteStore(':memory:')
    userId = store.createUser(ban, T0)!.id
    now = T0
  })
  afterEach(() => store.close())
  const service = (isBillingEnforced = false) => createEntitlementService({ store, now: () => now, policy: SMALL, isBillingEnforced })

  it('khách, người mới đăng ký và người pro được nhận đúng gói', () => {
    const s = service()
    expect(s.resolve(null).tier).toBe('guest')
    expect(s.resolve(userId)).toMatchObject({ tier: 'free', byokEnabled: false })
    store.setPlan(userId, 'pro', true, T0)
    expect(s.resolve(userId)).toMatchObject({ tier: 'pro', byokEnabled: true })
  })

  it('tắt tài khoản (không có store) thì ai cũng là khách', () => {
    const s = createEntitlementService({ store: null, now: () => now, policy: SMALL })
    expect(s.resolve('ai-do').tier).toBe('guest')
    expect(s.consume({ userId: 'ai-do' }, 'turns').isAllowed).toBe(true)
  })

  it('công tắc billing TẮT (mặc định): mọi gói có tính năng cốt lõi, Judge 2 model và BYOK vẫn chỉ cho pro', () => {
    const s = service()
    const guest = s.resolve(null)
    expect(s.can(guest, 'counterfactualFork')).toBe(true)
    expect(s.can(guest, 'screenshotImport')).toBe(true)
    expect(s.can(guest, 'byok')).toBe(false)
    expect(s.can(s.resolve(userId), 'dualModelJudge')).toBe(false)
    store.setPlan(userId, 'pro', false, T0)
    expect(s.can(s.resolve(userId), 'dualModelJudge')).toBe(true)
  })

  it('công tắc billing BẬT: tính năng theo đúng bảng gói', () => {
    const s = service(true)
    const guest = s.resolve(null)
    expect(s.can(guest, 'preSendCheck')).toBe(true)
    expect(s.can(guest, 'emailMode')).toBe(false)
    expect(s.can(s.resolve(userId), 'emailMode')).toBe(true)
    expect(s.can(s.resolve(userId), 'counterfactualFork')).toBe(false)
  })

  it('danh sách tính năng trả về không sửa được', () => {
    const ent = service().resolve(userId)
    expect(Object.isFrozen(ent.features)).toBe(true)
  })

  it('hết hạn mức ngày: từ chối, kèm số giây tới 0h giờ VN, không trừ thêm', () => {
    const s = service()
    expect(s.consume({ userId }, 'turns')).toEqual({ isAllowed: true, remaining: 2, retryAfterSeconds: 0 })
    s.consume({ userId }, 'turns')
    s.consume({ userId }, 'turns')
    const denied = s.consume({ userId }, 'turns')
    expect(denied).toEqual({ isAllowed: false, remaining: 0, retryAfterSeconds: 14 * 60 * 60 })
    expect(store.getEntitlement(userId)?.dailyTurnsUsed).toBe(3)
  })

  it('sang ngày mới giờ VN thì có lại đủ hạn mức', () => {
    const s = service()
    for (let i = 0; i < 3; i++) s.consume({ userId }, 'turns')
    now = Date.UTC(2027, 0, 15, 17, 0, 0)
    expect(s.consume({ userId }, 'turns')).toMatchObject({ isAllowed: true, remaining: 2 })
  })

  it('AI lỗi thì trả lại lượt (ca 14 blueprint)', () => {
    const s = service()
    for (let i = 0; i < 3; i++) s.consume({ userId }, 'turns')
    s.refund({ userId }, 'turns')
    expect(s.consume({ userId }, 'turns').isAllowed).toBe(true)
  })

  it('pro không giới hạn lượt chat nhưng vẫn có hạn mức ảnh', () => {
    store.setPlan(userId, 'pro', false, T0)
    const s = service()
    for (let i = 0; i < 100; i++) expect(s.consume({ userId }, 'turns')).toMatchObject({ isAllowed: true, remaining: null })
    for (let i = 0; i < 5; i++) s.consume({ userId }, 'vision')
    expect(s.consume({ userId }, 'vision').isAllowed).toBe(false)
  })

  it('khách đếm theo IP: hai IP không ảnh hưởng nhau, hạn mức 0 là không được dùng', () => {
    const s = service()
    expect(s.consume({ guestIp: '1.1.1.1' }, 'turns').isAllowed).toBe(true)
    expect(s.consume({ guestIp: '1.1.1.1' }, 'turns').isAllowed).toBe(true)
    expect(s.consume({ guestIp: '1.1.1.1' }, 'turns')).toMatchObject({ isAllowed: false, retryAfterSeconds: 14 * 60 * 60 })
    expect(s.consume({ guestIp: '2.2.2.2' }, 'turns').isAllowed).toBe(true)
    expect(s.consume({ guestIp: '2.2.2.2' }, 'vision').isAllowed).toBe(false)
    s.refund({ guestIp: '1.1.1.1' }, 'turns')
    expect(s.consume({ guestIp: '1.1.1.1' }, 'turns').isAllowed).toBe(true)
    now = Date.UTC(2027, 0, 16, 0, 0, 0)
    expect(s.consume({ guestIp: '1.1.1.1' }, 'turns')).toMatchObject({ isAllowed: true, remaining: 1 })
  })
})

describe('createEntitlementServiceFromEnv', () => {
  it('đọc con số từ biến môi trường, giá trị sai thì giữ mặc định', () => {
    const s = createEntitlementServiceFromEnv(null, { QUOTA_GUEST_TURNS: '1', QUOTA_GUEST_VISION: 'abc' }, () => T0)
    expect(s.consume({ guestIp: 'x' }, 'turns').isAllowed).toBe(true)
    expect(s.consume({ guestIp: 'x' }, 'turns').isAllowed).toBe(false)
    expect(s.consume({ guestIp: 'x' }, 'vision')).toMatchObject({ isAllowed: true, remaining: DEFAULT_POLICY.guest.dailyVision! - 1 })
  })
  it("'unlimited' bỏ giới hạn; BILLING_ENFORCED=true bật bảng tính năng", () => {
    const s = createEntitlementServiceFromEnv(null, { QUOTA_GUEST_TURNS: 'unlimited', BILLING_ENFORCED: 'true' }, () => T0)
    expect(s.consume({ guestIp: 'x' }, 'turns').remaining).toBeNull()
    expect(s.can(s.resolve(null), 'emailMode')).toBe(false)
  })
})
