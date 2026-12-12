import { Router, type Request, type Response } from 'express'
import { displayNameError, isAvatar, passwordError } from '../../shared/account'
import type { SettingsResponse, StatsResponse } from '../../shared/contract'
import { SCENARIOS } from '../../shared/scenarios'
import { parseSettings } from '../../shared/settings'
import { computeStats, getEarnedBadges } from '../../shared/stats'
import type { User } from '../store'
import { requireUser, sendInvalid, sendTooMany, type AccountContext } from './context'
import { isCredential, type GoogleVerifier } from './googleVerifier'
import { hashPassword, verifyPassword } from './password'
import { toMe } from './session'

const RECENT_GAMES = 20
const SCENARIO_IDS = SCENARIOS.map((s) => s.id)

// Các route /api/me/*: chỉ đụng tới dữ liệu của chính người đang đăng nhập.
export function createProfileRoutes(ctx: AccountContext, google: GoogleVerifier | null): Router {
  const { store, now, sessions, limits } = ctx
  const router = Router()

  /** Xác nhận lại danh tính trước việc quan trọng, bằng mật khẩu hoặc Google đã nối. false = đã tự trả lỗi. */
  async function confirmIdentity(req: Request, res: Response, user: User): Promise<boolean> {
    const { currentPassword: password, googleCredential } = req.body ?? {}
    if (googleCredential !== undefined) return confirmGoogle(req, res, user, googleCredential)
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

  async function confirmGoogle(req: Request, res: Response, user: User, credential: unknown): Promise<boolean> {
    const limit = limits.loginByIp.hit(req.ip ?? '')
    if (!limit.isAllowed) {
      sendTooMany(res, limit.retryAfterSeconds)
      return false
    }
    const profile = google && isCredential(credential) ? await google.verify(credential) : null
    if (profile && user.googleSub !== null && profile.sub === user.googleSub) return true
    sendInvalid(res, 'Hãy chọn đúng tài khoản Google bạn dùng để vào game')
    return false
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
    const { password } = req.body ?? {}
    const badPassword = passwordError(password)
    if (badPassword) return sendInvalid(res, badPassword, 'password')
    if (!(await confirmIdentity(req, res, user))) return
    store.setPasswordHash(user.id, await hashPassword(password))
    sessions.endOthers(req, user.id)
    res.json({ ok: true })
  })

  router.delete('/', async (req, res) => {
    const user = requireUser(ctx, req, res)
    if (!user) return
    if (!(await confirmIdentity(req, res, user))) return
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
