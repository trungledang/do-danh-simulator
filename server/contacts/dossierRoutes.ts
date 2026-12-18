import { Router, type Response } from 'express'
import type { ApiError, DossierListResponse, DossierResponse } from '../../shared/contract'
import type { AccountContext } from '../account/context'
import { createAdmit, type AdmitDeps } from '../billing/admit'
import { checkDossierInput, toPublicDossier } from '../rehearsal/character'

// /api/dossiers: "Người quen của bạn" (v3.0 W2, F48). Lưu hồ sơ cần đăng nhập.

export const MAX_DOSSIERS = 50

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

export interface DossierDeps extends AdmitDeps {
  account: AccountContext | null
  now: () => number
}

export function createDossierRoutes(deps: DossierDeps): Router {
  const { account, now } = deps
  const { userOf } = createAdmit(deps)
  const router = Router()

  // Hồ sơ đã lưu: cần đăng nhập.
  router.use((req, res, next) => {
    if (!account || !userOf(req)) return sendError(res, 401, 'Bạn cần đăng nhập để lưu người quen')
    next()
  })

  router.get('/', (req, res) => {
    const user = userOf(req)!
    const body: DossierListResponse = { dossiers: account!.store.listDossiers(user.id).map(toPublicDossier) }
    res.json(body)
  })

  router.post('/', (req, res) => {
    const user = userOf(req)!
    if (account!.store.listDossiers(user.id).length >= MAX_DOSSIERS) {
      return sendError(res, 409, `Bạn đã có ${MAX_DOSSIERS} người quen, xoá bớt một người để thêm nhé`)
    }
    const checked = checkDossierInput(req.body)
    if (!checked.ok) return sendError(res, 400, checked.error)
    const body: DossierResponse = { dossier: toPublicDossier(account!.store.createDossier(user.id, checked.value, now())) }
    res.status(201).json(body)
  })

  router.put('/:id', (req, res) => {
    const user = userOf(req)!
    const existing = account!.store.findDossier(req.params.id, user.id)
    if (!existing) return sendError(res, 404, 'Không tìm thấy hồ sơ này')
    // secretWish null = giữ điều thầm mong cũ (FE không biết nội dung đang ẩn), "" = xoá.
    const checked = checkDossierInput(req.body, existing)
    if (!checked.ok) return sendError(res, 400, checked.error)
    const updated = account!.store.updateDossier(existing.id, user.id, checked.value, now())
    if (!updated) return sendError(res, 404, 'Không tìm thấy hồ sơ này')
    const body: DossierResponse = { dossier: toPublicDossier(updated) }
    res.json(body)
  })

  router.delete('/:id', (req, res) => {
    const user = userOf(req)!
    if (!account!.store.deleteDossier(req.params.id, user.id)) return sendError(res, 404, 'Không tìm thấy hồ sơ này')
    res.status(204).end()
  })

  return router
}
