import { Router, type Request, type Response } from 'express'
import type { ApiError, Note, NoteKind, NoteListResponse, NoteResponse } from '../../shared/contract'
import { NOTE_LIMITS } from '../../shared/contract'
import type { AccountContext } from '../account/context'
import type { NoteRecord, StoredNote } from '../store'

// /api/notes: sổ tay cá nhân (v3.0 W4, F62). Chỉ người đã đăng nhập; mỗi người tối đa NOTE_LIMITS.max ghi chú.
// dossierId phải là hồ sơ người quen của chính người này. Xoá hồ sơ đó thì ghi chú về người đó bị xoá theo
// (khoá ngoại ON DELETE CASCADE từ migration 5, xem DECISIONS.md).

const KINDS: readonly NoteKind[] = ['phrase', 'insight', 'playbook_pin']
const NOT_FOUND = 'Không tìm thấy ghi chú này'
const DOSSIER_NOT_FOUND = 'Không tìm thấy người quen này'

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

const chars = (s: string) => [...s].length
const BIDI = /[\u202a-\u202e\u2066-\u2069]/g
/** Một dòng (tiêu đề, thẻ): NFC, bỏ ký tự định hướng, ký tự điều khiển thành khoảng trắng, gộp khoảng trắng. */
const cleanLine = (s: string) =>
  s
    .normalize('NFC')
    .replace(BIDI, '')
    // oxlint-disable-next-line no-control-regex -- cố ý bỏ ký tự điều khiển
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
/** Nội dung nhiều dòng: giữ xuống dòng và tab, bỏ ký tự điều khiển khác và ký tự định hướng. */
const cleanText = (s: string) =>
  s
    .normalize('NFC')
    .replace(BIDI, '')
    .replace(/\r\n?/g, '\n')
    // oxlint-disable-next-line no-control-regex -- cố ý bỏ ký tự điều khiển
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()

type Checked = { ok: true; value: NoteRecord } | { ok: false; status: number; error: string }

export function toPublicNote(n: StoredNote): Note {
  return { id: n.id, kind: n.kind, title: n.title, content: n.content, dossierId: n.dossierId, tags: [...n.tags], createdAt: n.createdAt, updatedAt: n.updatedAt }
}

export interface NoteDeps {
  account: AccountContext | null
  now: () => number
}

export function createNoteRoutes({ account, now }: NoteDeps): Router {
  const router = Router()
  const userOf = (req: Request) => account?.sessions.findUser(req) ?? null

  /** Kiểm NoteInput: kind, title 1..80, content 1..600, tags ≤ 5 (mỗi thẻ 1..24, bỏ trùng), dossierId của chính mình. */
  function checkNote(body: unknown, userId: string): Checked {
    const bad = (error: string): Checked => ({ ok: false, status: 400, error })
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return bad('Thiếu nội dung ghi chú')
    const b = body as Record<string, unknown>
    if (!KINDS.includes(b.kind as NoteKind)) return bad('Loại ghi chú không hợp lệ')
    const title = typeof b.title === 'string' ? cleanLine(b.title) : ''
    if (chars(title) < 1 || chars(title) > NOTE_LIMITS.title) return bad(`Tiêu đề dài từ 1 tới ${NOTE_LIMITS.title} ký tự`)
    const content = typeof b.content === 'string' ? cleanText(b.content) : ''
    if (chars(content) < 1 || chars(content) > NOTE_LIMITS.content) return bad(`Nội dung dài từ 1 tới ${NOTE_LIMITS.content} ký tự`)
    if (b.tags !== undefined && !Array.isArray(b.tags)) return bad('tags phải là danh sách')
    const tags: string[] = []
    for (const raw of (b.tags as unknown[] | undefined) ?? []) {
      const tag = typeof raw === 'string' ? cleanLine(raw) : ''
      if (chars(tag) < 1 || chars(tag) > NOTE_LIMITS.tag) return bad(`Mỗi thẻ dài từ 1 tới ${NOTE_LIMITS.tag} ký tự`)
      if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag)
    }
    if (tags.length > NOTE_LIMITS.tags) return bad(`Tối đa ${NOTE_LIMITS.tags} thẻ`)
    let dossierId: string | null = null
    if (b.dossierId !== undefined && b.dossierId !== null) {
      if (typeof b.dossierId !== 'string' || b.dossierId === '') return bad('dossierId không hợp lệ')
      if (!account!.store.findDossier(b.dossierId, userId)) return { ok: false, status: 404, error: DOSSIER_NOT_FOUND }
      dossierId = b.dossierId
    }
    return { ok: true, value: { kind: b.kind as NoteKind, title, content, dossierId, tags } }
  }

  router.use((req, res, next) => {
    if (!account || !userOf(req)) return sendError(res, 401, 'Bạn cần đăng nhập để dùng sổ tay')
    next()
  })

  router.get('/', (req, res) => {
    const user = userOf(req)!
    const { dossierId } = req.query
    if (dossierId !== undefined && (typeof dossierId !== 'string' || dossierId === '')) return sendError(res, 400, 'dossierId không hợp lệ')
    const body: NoteListResponse = { notes: account!.store.listNotes(user.id, dossierId).map(toPublicNote) }
    res.json(body)
  })

  router.post('/', (req, res) => {
    const user = userOf(req)!
    const checked = checkNote(req.body, user.id)
    if (!checked.ok) return sendError(res, checked.status, checked.error)
    if (account!.store.countNotes(user.id) >= NOTE_LIMITS.max) {
      return sendError(res, 409, `Sổ tay đã có ${NOTE_LIMITS.max} ghi chú, xoá bớt một ghi chú để thêm nhé`)
    }
    const body: NoteResponse = { note: toPublicNote(account!.store.createNote(user.id, checked.value, now())) }
    res.status(201).json(body)
  })

  router.put('/:id', (req, res) => {
    const user = userOf(req)!
    // Ghi chú của người khác hay không có: 404 trước, không để lộ gì qua lỗi kiểm dữ liệu.
    if (!account!.store.findNote(req.params.id, user.id)) return sendError(res, 404, NOT_FOUND)
    const checked = checkNote(req.body, user.id)
    if (!checked.ok) return sendError(res, checked.status, checked.error)
    const updated = account!.store.updateNote(req.params.id, user.id, checked.value, now())
    if (!updated) return sendError(res, 404, NOT_FOUND)
    const body: NoteResponse = { note: toPublicNote(updated) }
    res.json(body)
  })

  router.delete('/:id', (req, res) => {
    const user = userOf(req)!
    if (!account!.store.deleteNote(req.params.id, user.id)) return sendError(res, 404, NOT_FOUND)
    res.status(204).end()
  })

  return router
}
