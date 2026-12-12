import { Router, type Request, type Response } from 'express'
import { displayNameError, isAvatar, passwordError } from '../../shared/account'
import type { SettingsResponse, StatsResponse } from '../../shared/contract'
import { SCENARIOS } from '../../shared/scenarios'
import { parseSettings } from '../../shared/settings'
import { computeStats, getEarnedBadges } from '../../shared/stats'
import type { User } from '../store'
import { requireUser, sendInvalid, sendTooMany, type AccountContext } from './context'
import { hashPassword, verifyPassword } from './password'
import { toMe } from './session'

const RECENT_GAMES = 20
const SCENARIO_IDS = SCENARIOS.map((s) => s.id)

// Các route /api/me/*: chỉ đụng tới dữ liệu của chính người đang đăng nhập.
export function createProfileRoutes(ctx: AccountContext): Router {
  const { store, now, sessions, limits } = ctx
  const router = Router()

  /** Hỏi lại mật khẩu trước việc quan trọng. false = đã tự trả lỗi. */
  async function confirmPassword(req: Request, res: Response, user: User, password: unknown): Promise<boolean> {
    if (typeof password !== 'string' || password === '') {
      sendInvalid(res, 'Nhập mật khẩu hiện tại', 'currentPassword')
      return false
    }
    const key = `${req.ip}|${user.email}`
    const limit = limits.loginByAccount.hit(key)
    if (!limit.isAllowed) {
      sendTooMany(res, limit.retryAfterSeconds)
      return false
    }
    if (!(await verifyPassword(password.slice(0, 200), user.passwordHash))) {
      sendInvalid(res, 'Mật khẩu hiện tại chưa đúng', 'currentPassword')
      return false
    }
    limits.loginByAccount.reset(key)
    return true
  }

  router.patch('/', (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const { displayName, avatar } = req.body ?? {}
    const nameError = displayNameError(displayName)
    if (nameError) return sendInvalid(res, nameError, 'displayName')
    if (!isAvatar(avatar)) return sendInvalid(res, 'Chọn một avatar trong danh sách', 'avatar')
    const profile = { displayName: displayName.trim(), avatar }
    store.updateProfile(user.id, profile)
    res.json({ user: toMe({ ...user, ...profile }) })
  })

  router.post('/password', async (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const { currentPassword, password } = req.body ?? {}
    const badPassword = passwordError(password)
    if (badPassword) return sendInvalid(res, badPassword, 'password')
    if (!(await confirmPassword(req, res, user, currentPassword))) return
    store.setPasswordHash(user.id, await hashPassword(password))
    sessions.endOthers(req, user.id)
    res.json({ ok: true })
  })

  router.delete('/', async (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    if (!(await confirmPassword(req, res, user, req.body?.currentPassword))) return
    store.deleteUser(user.id)
    sessions.end(req, res)
    res.json({ ok: true })
  })

  router.get('/stats', (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const games = store.listFinishedGames(user.id)
    const body: StatsResponse = {
      stats: computeStats(games, SCENARIO_IDS),
      badges: getEarnedBadges(games, SCENARIO_IDS),
      recentGames: games.slice(-RECENT_GAMES).reverse(),
    }
    res.json(body)
  })

  router.get('/settings', (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const saved = store.getSettings(user.id)
    const body: SettingsResponse = { settings: saved === null ? null : parseSettings(saved) }
    res.json(body)
  })

  router.put('/settings', (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    const settings = parseSettings(req.body)
    store.saveSettings(user.id, settings, now())
    res.json({ settings } satisfies SettingsResponse)
  })

  return router
}
