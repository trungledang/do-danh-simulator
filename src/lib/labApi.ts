import type { AutopsyRequest, AutopsyResponse, NoteInput, NoteListResponse, NoteResponse } from '../../shared/contract'
import { request } from './http'

// Client cho phòng phân tích tâm lý (v3.0 W4): phân tích sau trận và sổ tay cá nhân.
// Cùng quy ước với src/lib/rehearsalApi.ts (cookie, ApiRequestError, 429 kèm giây chờ).
const id = (value: string) => encodeURIComponent(value)

/** Phân tích từng tin của người chơi (tốn 1 lượt AI; AI lỗi thì 200 isPartial, không mất lượt). */
export const getAutopsy = (req: AutopsyRequest) => request<AutopsyResponse>('/api/rehearsal/autopsy', req)

/** Sổ tay: mới sửa trước. Có dossierId thì chỉ ghi chú về người đó. */
export const listNotes = (dossierId?: string) => request<NoteListResponse>(dossierId ? `/api/notes?dossierId=${id(dossierId)}` : '/api/notes')
export const createNote = (input: NoteInput) => request<NoteResponse>('/api/notes', input)
export const updateNote = (noteId: string, input: NoteInput) => request<NoteResponse>(`/api/notes/${id(noteId)}`, input, 'PUT')
export const deleteNote = (noteId: string) => request<void>(`/api/notes/${id(noteId)}`, undefined, 'DELETE')
