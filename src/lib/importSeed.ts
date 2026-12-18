import { DOSSIER_LIMITS, type ChatMessage, type DossierInput, type ImportedMessage, type ImportResponse, type RehearsalStartRequest } from '../../shared/contract'

// Thẻ xác nhận sau khi nhập ảnh hoặc dán chữ (v3.0 W2, 7A): đổi vai, sửa nhanh, dựng yêu cầu vào phòng tập.

export const swapSpeakers = (messages: readonly ImportedMessage[]): ImportedMessage[] =>
  messages.map((m) => ({ ...m, speaker: m.speaker === 'partner' ? 'user' : 'partner' }))

/** "đang dỗi" và "dỗi" đều đọc thành "đang dỗi" trong câu "Lan đang … vì …". */
export function feelingPhrase(feeling: string): string {
  return feeling.trim().replace(/^đang\s+/i, '') || 'buồn'
}

export interface ImportEdits {
  name: string
  feeling: string
  reason: string
}

export const editsOf = (result: ImportResponse): ImportEdits => ({ name: result.partnerName, feeling: result.partnerFeeling, reason: result.reason })

/** Nhân vật gửi đi: bản nháp của server cộng các ô người chơi vừa sửa. */
export function applyEdits(result: ImportResponse, edits: ImportEdits): DossierInput {
  const name = edits.name.trim().slice(0, DOSSIER_LIMITS.name) || result.draft.name
  const reason = edits.reason.trim().slice(0, DOSSIER_LIMITS.defaultReason)
  const feeling = edits.feeling.trim()
  const isFeelingEdited = feeling !== '' && feeling !== result.partnerFeeling.trim()
  const description = isFeelingEdited
    ? [`Đang ${feelingPhrase(feeling)}.`, result.draft.description ?? ''].join(' ').trim().slice(0, DOSSIER_LIMITS.description)
    : result.draft.description
  return { ...result.draft, name, defaultReason: reason || result.draft.defaultReason, description: description ?? null }
}

/**
 * seed = các tin TRƯỚC tin cuối của đối phương (tối đa 12, mỗi tin ≤ 300 ký tự), opening = tin cuối của đối phương.
 * Không có tin nào của đối phương thì không gửi opening (server dùng câu mặc định).
 */
export function buildImportStart(messages: readonly ImportedMessage[], character: DossierInput): Pick<RehearsalStartRequest, 'character' | 'seed' | 'opening'> {
  const lastPartner = messages.findLastIndex((m) => m.speaker === 'partner')
  const before = lastPartner >= 0 ? messages.slice(0, lastPartner) : messages
  const seed: ChatMessage[] = before
    .map((m) => ({ role: m.speaker, text: m.text.trim().slice(0, DOSSIER_LIMITS.seedText) }))
    .filter((m) => m.text !== '')
    .slice(-DOSSIER_LIMITS.seedMessages)
  const opening = lastPartner >= 0 ? messages[lastPartner].text.trim().slice(0, DOSSIER_LIMITS.opening) : ''
  return { character, ...(seed.length > 0 && { seed }), ...(opening && { opening }) }
}
