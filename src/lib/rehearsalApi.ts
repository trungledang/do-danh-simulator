import type {
  DossierDraftRequest,
  DossierDraftResponse,
  DossierInput,
  DossierListResponse,
  DossierResponse,
  HintResponse,
  RehearsalHintRequest,
  ImportResponse,
  ImportScreenshotRequest,
  ImportTextRequest,
  PreSendRequest,
  PreSendResponse,
  RehearsalForkRequest,
  RehearsalStartRequest,
  RehearsalState,
  RehearsalTreeResponse,
  RehearsalTurnRequest,
  RehearsalTurnResponse,
} from '../../shared/contract'
import { request } from './http'

// Client cho phòng tập v3 (W1 F46, W2): cùng quy ước với src/lib/api.ts (cookie, ApiRequestError, 429 kèm giây chờ).
const id = (value: string) => encodeURIComponent(value)

export const startRehearsal = (req: RehearsalStartRequest) => request<RehearsalState>('/api/rehearsal/sessions', req)
export const postRehearsalHint = (req: RehearsalHintRequest) => request<HintResponse>('/api/rehearsal/hint', req)
export const postRehearsalTurn = (req: RehearsalTurnRequest) => request<RehearsalTurnResponse>('/api/rehearsal/turn', req)
export const getRehearsalTree = (sessionId: string) => request<RehearsalTreeResponse>(`/api/rehearsal/sessions/${id(sessionId)}`)
export const forkRehearsal = (sessionId: string, req: RehearsalForkRequest) =>
  request<RehearsalTreeResponse>(`/api/rehearsal/sessions/${id(sessionId)}/fork`, req)

export const listDossiers = () => request<DossierListResponse>('/api/dossiers')
export const createDossier = (input: DossierInput) => request<DossierResponse>('/api/dossiers', input)
export const updateDossier = (dossierId: string, input: DossierInput) => request<DossierResponse>(`/api/dossiers/${id(dossierId)}`, input, 'PUT')
export const deleteDossier = (dossierId: string) => request<void>(`/api/dossiers/${id(dossierId)}`, undefined, 'DELETE')
export const draftDossier = (req: DossierDraftRequest) => request<DossierDraftResponse>('/api/dossiers/draft', req)

export const importScreenshot = (req: ImportScreenshotRequest) => request<ImportResponse>('/api/import/screenshot', req)
export const importText = (req: ImportTextRequest) => request<ImportResponse>('/api/import/text', req)

// W3: dán tin nháp sắp gửi ngoài đời → dự báo tác động, soi từng câu, tối đa 2 bản sửa nhẹ
export const checkPresend = (req: PreSendRequest) => request<PreSendResponse>('/api/presend', req)
