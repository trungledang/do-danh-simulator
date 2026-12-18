import { Router, type Response } from 'express'
import type { ApiError, DossierDraftResponse, DossierListResponse, DossierResponse } from '../../shared/contract'
import type { AccountContext } from '../account/context'
import { createAdmit, type AdmitDeps } from '../billing/admit'
import type { Llm } from '../llm'
import { checkDossierInput, checkOpening, defaultOpening, promptLang, toPublicDossier } from '../rehearsal/character'
import { parseChatLang } from '../validate'
import { DRAFT_SCHEMA, DRAFT_SYSTEM, normalizeDraft, quickDraft } from './analysis'

// /api/dossiers: "Người quen của bạn" (v3.0 W2, F48–F49). Lưu hồ sơ cần đăng nhập; tạo nhanh từ một câu thì khách cũng dùng được.

export const MAX_DOSSIERS = 50
const DRAFT_MIN = 5
const DRAFT_MAX = 300

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

export interface DossierDeps extends AdmitDeps {
  llm: Llm
  account: AccountContext | null
  now: () => number
}

export function createDossierRoutes(deps: DossierDeps): Router {
  const { llm, account, now } = deps
  const { userOf, admit, refund } = createAdmit(deps)
  const router = Router()

  // Tạo nhanh: AI điền hồ sơ từ một câu; AI bận hoặc trả sai dạng thì tách câu bằng luật đơn giản và trả lại lượt.
  router.post('/draft', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const lang = parseChatLang(body.chatLang)
    if (!lang.ok) return sendError(res, 400, lang.error)
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if ([...text].length < DRAFT_MIN || [...text].length > DRAFT_MAX) {
      return sendError(res, 400, `Tả người ấy trong ${DRAFT_MIN} tới ${DRAFT_MAX} ký tự nhé`)
    }
    if (!admit(req, res)) return
    let response: DossierDraftResponse | null = null
    try {
      const raw = await llm.generateJson({
        system: DRAFT_SYSTEM[lang.value],
        history: [],
        message: `<<<MÔ TẢ\n${text.replace(/<{2,}|>{2,}/g, '')}\nMÔ TẢ>>>`,
        jsonSchema: DRAFT_SCHEMA,
        temperature: 0.3,
      })
      const parsed = JSON.parse(raw) as Record<string, unknown>
      // Không có tên = AI trả sai dạng (vd. chế độ thử trả lời kiểu phiên chơi): dùng bản tách câu.
      const draft = typeof parsed === 'object' && parsed !== null && typeof parsed.name === 'string' ? normalizeDraft(parsed, { name: quickDraft(text, lang.value).name, lang: lang.value }) : null
      if (draft) {
        const opening = checkOpening(parsed.opening)
        response = { draft, opening: (opening.ok && opening.value) || defaultOpening(promptLang(draft.chatLang)) }
      }
    } catch {
      /* AI lỗi hoặc JSON hỏng: dùng bản tách câu bên dưới */
    }
    if (!response) {
      refund(req)
      const draft = quickDraft(text, lang.value)
      response = { draft, opening: defaultOpening(lang.value) }
    }
    res.json(response)
  })

  // Từ đây trở xuống là hồ sơ đã lưu: cần đăng nhập.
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
