import { describe, expect, it } from 'vitest'
import type { Llm } from '../llm'
import { createSiteGuard, PROVIDER_QUOTA_TEXT, readDailyBudget, SITE_BUDGET_TEXT, SITE_DAY_MS } from './siteGuard'

describe('SiteGuard: ngân sách AI chung của cả trang (F79)', () => {
  it('cho tối đa dailyBudget lượt trong 24 giờ, báo câu dễ hiểu và số giây phải chờ', () => {
    let at = 0
    const guard = createSiteGuard({ dailyBudget: 2, now: () => at })
    expect(guard.admit().isAllowed).toBe(true)
    at = 1_000
    expect(guard.admit().isAllowed).toBe(true)
    const blocked = guard.admit()
    expect(blocked).toEqual({ isAllowed: false, retryAfterSeconds: SITE_DAY_MS / 1000 - 1, error: SITE_BUDGET_TEXT })
    at = SITE_DAY_MS + 1 // lượt đầu đã quá 24 giờ
    expect(guard.admit().isAllowed).toBe(true)
  })

  it('trả lại lượt khi AI lỗi: người sau vẫn dùng được', () => {
    const guard = createSiteGuard({ dailyBudget: 1, now: () => 0 })
    expect(guard.admit().isAllowed).toBe(true)
    guard.refund()
    expect(guard.admit().isAllowed).toBe(true)
  })

  it('null = không giới hạn (chạy ở máy)', () => {
    const guard = createSiteGuard({ dailyBudget: null })
    for (let i = 0; i < 1_000; i++) expect(guard.admit().isAllowed).toBe(true)
  })

  it('nhà cung cấp trả 429: tạm nghỉ cả trang, hết giờ nghỉ thì mở lại', async () => {
    let at = 0
    const guard = createSiteGuard({ dailyBudget: null, now: () => at, cooldownMs: 60_000 })
    const failing: Llm = { generateJson: async () => Promise.reject(Object.assign(new Error('quota'), { status: 429 })) }
    await expect(guard.wrap(failing).generateJson({ system: '', history: [], message: '' })).rejects.toThrow('quota')
    at = 30_000
    expect(guard.admit()).toEqual({ isAllowed: false, retryAfterSeconds: 30, error: PROVIDER_QUOTA_TEXT })
    at = 60_001
    expect(guard.admit().isAllowed).toBe(true)
  })

  it('lỗi khác 429 không làm cả trang nghỉ', async () => {
    const guard = createSiteGuard({ dailyBudget: null })
    const failing: Llm = { generateJson: async () => Promise.reject(Object.assign(new Error('quá tải'), { status: 503 })) }
    await expect(guard.wrap(failing).generateJson({ system: '', history: [], message: '' })).rejects.toThrow()
    expect(guard.admit().isAllowed).toBe(true)
  })

  it('AI_DAILY_BUDGET: số nguyên dương, còn lại là không giới hạn', () => {
    expect(readDailyBudget('300')).toBe(300)
    expect(readDailyBudget(undefined)).toBeNull()
    expect(readDailyBudget('')).toBeNull()
    expect(readDailyBudget('0')).toBeNull()
    expect(readDailyBudget('abc')).toBeNull()
    expect(readDailyBudget('1.5')).toBeNull()
  })
})
