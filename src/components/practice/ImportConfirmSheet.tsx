import { useState } from 'react'
import { DOSSIER_LIMITS, type ChatMessage, type ImportResponse, type RehearsalChannel, type RehearsalMode, type RehearsalState } from '../../../shared/contract'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, SECONDARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { normalizeDossier } from '../../lib/dossierForm'
import { applyEdits, buildImportStart, editsOf, feelingPhrase, swapSpeakers, type ImportEdits } from '../../lib/importSeed'
import { createDossier, startRehearsal } from '../../lib/rehearsalApi'
import CountedField from '../dossier/CountedField'
import Sheet from '../Sheet'
import ChannelPicker from './ChannelPicker'
import ModePicker from './ModePicker'

interface Props {
  result: ImportResponse
  isLoggedIn: boolean
  onClose: () => void
  /** phiên vừa tạo và đoạn chat thật đã gửi làm bối cảnh */
  onStarted: (state: RehearsalState, context: ChatMessage[]) => void
  onSessionExpired: () => void
  /** W4: cách tập chọn sẵn, lấy từ cài đặt "Cách tập mặc định" */
  defaultMode?: RehearsalMode
}

/** Thẻ xác nhận bắt buộc trước khi vào phòng tập: AI hiểu đúng chưa, ai là ai, sửa nhanh nếu sai. */
export default function ImportConfirmSheet({ result, isLoggedIn, onClose, onStarted, onSessionExpired, defaultMode = 'ranked' }: Props) {
  const [messages, setMessages] = useState(result.messages)
  const [edits, setEdits] = useState<ImportEdits>(() => editsOf(result))
  const [isEditing, setIsEditing] = useState(false)
  const [mode, setMode] = useState<RehearsalMode>(defaultMode)
  const [channel, setChannel] = useState<RehearsalChannel>('chat')
  const [busy, setBusy] = useState<'start' | 'save' | null>(null)
  const [error, setError] = useState('')
  const [savedName, setSavedName] = useState<string | null>(null)
  const name = edits.name.trim() || result.partnerName

  async function enter() {
    setError('')
    setBusy('start')
    const start = buildImportStart(messages, applyEdits(result, edits))
    try {
      onStarted(await startRehearsal({ ...start, mode, channel }), start.seed ?? [])
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }

  async function save() {
    setError('')
    setBusy('save')
    try {
      const { dossier } = await createDossier(normalizeDossier(applyEdits(result, edits)))
      setSavedName(dossier.name)
    } catch (err) {
      if (hasStatus(err, 401)) onSessionExpired()
      else setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet
      title="AI đọc được gì?"
      onClose={onClose}
      footer={
        <>
          {error && (
            <p role="alert" className="rounded-input bg-emotion-furious-soft px-4 py-2 text-sm font-semibold text-emotion-furious">
              ⚠️ {error}
            </p>
          )}
          {savedName && (
            <p role="status" className="text-center text-sm text-ink-muted">
              Đã lưu {savedName} vào "Người quen của bạn".
            </p>
          )}
          <button type="button" onClick={() => void enter()} disabled={busy !== null} className={PRIMARY_BUTTON}>
            {busy === 'start' ? 'Đang mở phòng tập…' : 'Vào phòng tập'}
          </button>
          {isLoggedIn && (
            <button type="button" onClick={() => void save()} disabled={busy !== null || savedName !== null} className={SECONDARY_BUTTON}>
              {busy === 'save' ? 'Đang lưu…' : savedName ? 'Đã lưu vào người quen' : 'Lưu vào người quen'}
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <section aria-label="AI hiểu" className="flex flex-col gap-2 rounded-card bg-card p-4 shadow-card">
          <p className="text-base text-ink">
            AI hiểu: <strong>{name}</strong> đang <strong>{feelingPhrase(edits.feeling)}</strong> vì <strong>{edits.reason.trim() || 'chưa rõ'}</strong>.
            Bên trái là đối phương, bên phải là bạn.
          </p>
          <button type="button" onClick={() => setIsEditing((v) => !v)} aria-expanded={isEditing} className={`${TEXT_BUTTON} self-start`}>
            {isEditing ? 'Xong, ẩn ô sửa' : 'Sửa tên, cảm xúc, lý do'}
          </button>
          {isEditing && (
            <div className="flex flex-col gap-3">
              <CountedField label="Tên đối phương" value={edits.name} onChange={(v) => setEdits({ ...edits, name: v })} maxLength={DOSSIER_LIMITS.name} />
              <CountedField label="Đang cảm thấy" value={edits.feeling} onChange={(v) => setEdits({ ...edits, feeling: v })} maxLength={60} />
              <CountedField
                label="Vì sao"
                value={edits.reason}
                onChange={(v) => setEdits({ ...edits, reason: v })}
                maxLength={DOSSIER_LIMITS.defaultReason}
                isMultiline
              />
            </div>
          )}
        </section>

        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-ink">Đoạn chat đọc được</h3>
          <button type="button" onClick={() => setMessages(swapSpeakers)} className="min-h-11 rounded-chip border-2 border-primary px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary-soft">
            ⇄ Đổi vai
          </button>
        </div>
        <ol aria-label="Đoạn chat đọc được" className="flex flex-col gap-2 rounded-card bg-surface-low p-3">
          {messages.map((m, i) => {
            const isUser = m.speaker === 'user'
            return (
              <li key={i} data-speaker={m.speaker} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <p
                  className={`max-w-[85%] rounded-bubble px-4 py-2 text-base whitespace-pre-wrap ${
                    isUser ? 'rounded-br-bubble-tail bg-primary text-on-primary' : 'rounded-bl-bubble-tail bg-card text-ink shadow-card'
                  }`}
                >
                  <span className="sr-only">{isUser ? 'Bạn: ' : `${name}: `}</span>
                  {m.text}
                </p>
              </li>
            )
          })}
          {messages.length === 0 && <li className="text-sm text-ink-muted">Chưa đọc được tin nào, bạn vẫn vào tập được với nhân vật này.</li>}
        </ol>

        {result.subtext && (
          <section aria-label="Ẩn ý" className="flex flex-col gap-1 rounded-card bg-primary-soft p-4">
            <h3 className="text-base font-bold text-primary">💭 Ẩn ý</h3>
            <p className="text-base text-ink">{result.subtext}</p>
          </section>
        )}

        <ModePicker value={mode} onChange={setMode} />
        <ChannelPicker value={channel} onChange={setChannel} />
      </div>
    </Sheet>
  )
}
