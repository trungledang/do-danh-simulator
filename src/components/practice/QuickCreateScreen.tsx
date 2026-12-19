import { useState, type FormEvent, type ReactNode } from 'react'
import { DOSSIER_LIMITS, type DossierInput, type RehearsalChannel, type RehearsalGoal, type RehearsalMode, type RehearsalState } from '../../../shared/contract'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../lib/buttonStyles'
import { createDossier, draftDossier, startRehearsal } from '../../lib/rehearsalApi'
import { fill } from '../../i18n'
import { useDictionary } from '../../lib/uiLang'
import CountedField from '../dossier/CountedField'
import DossierEditorSheet from '../dossier/DossierEditorSheet'
import ScreenHeader from '../ScreenHeader'
import ChannelPicker from './ChannelPicker'
import DraftPreview from './DraftPreview'
import GoalPicker from './GoalPicker'
import ModePicker from './ModePicker'

interface Props {
  /** đã đăng nhập thì có thêm "Lưu vào người quen" */
  isLoggedIn: boolean
  onBack: () => void
  onStarted: (state: RehearsalState) => void
  onSessionExpired: () => void
  /** W4: cách tập chọn sẵn, lấy từ cài đặt "Cách tập mặc định" */
  defaultMode?: RehearsalMode
  /** nút ⚙️ ở góc phải (W4: tới Panic Clear trong 2 lần chạm) */
  settingsButton?: ReactNode
}

const TEXT_MIN = 5
const TEXT_MAX = 300

/** Tạo nhanh nhân vật từ một dòng mô tả (khách cũng dùng được), xem lại, sửa rồi vào tập. */
export default function QuickCreateScreen({ isLoggedIn, onBack, onStarted, onSessionExpired, defaultMode = 'ranked', settingsButton }: Props) {
  const dict = useDictionary()
  const t = dict.practiceUi.quick
  const [description, setDescription] = useState('')
  const [draft, setDraft] = useState<DossierInput | null>(null)
  const [opening, setOpening] = useState('')
  const [goalType, setGoalType] = useState<RehearsalGoal>('apology')
  const [mode, setMode] = useState<RehearsalMode>(defaultMode)
  const [channel, setChannel] = useState<RehearsalChannel>('chat')
  const [busy, setBusy] = useState<'draft' | 'start' | 'save' | null>(null)
  const [error, setError] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [savedName, setSavedName] = useState<string | null>(null)
  const trimmed = description.trim()

  async function handleDraft(e: FormEvent) {
    e.preventDefault()
    if (trimmed.length < TEXT_MIN || busy) return
    setError('')
    setBusy('draft')
    try {
      const res = await draftDossier({ text: trimmed })
      setDraft(res.draft)
      setOpening(res.opening.slice(0, DOSSIER_LIMITS.opening))
      setSavedName(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  async function handleStart() {
    if (!draft || busy) return
    setError('')
    setBusy('start')
    try {
      const line = opening.trim()
      onStarted(await startRehearsal({ character: draft, mode, channel, ...(goalType !== 'apology' && { goalType }), ...(line && { opening: line }) }))
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }

  async function handleSave() {
    if (!draft || busy) return
    setError('')
    setBusy('save')
    try {
      const { dossier } = await createDossier(draft)
      setSavedName(dossier.name)
    } catch (err) {
      if (hasStatus(err, 401)) onSessionExpired()
      else setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 px-4 py-4">
      <ScreenHeader title={t.title} backLabel={dict.common.backToPicker} onBack={onBack} action={settingsButton} />

      <form onSubmit={handleDraft} className="flex flex-col gap-3">
        <CountedField
          label={t.who}
          value={description}
          onChange={setDescription}
          maxLength={TEXT_MAX}
          isMultiline
          placeholder={t.whoPlaceholder}
          hint={t.whoHint}
        />
        <button type="submit" disabled={trimmed.length < TEXT_MIN || busy !== null} className={draft ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
          {busy === 'draft' ? t.drafting : draft ? t.redraft : t.draft}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
          ⚠️ {error}
        </p>
      )}

      {draft && (
        <>
          <DraftPreview draft={draft} onEdit={() => setIsEditing(true)} />
          <CountedField
            label={fill(t.opening, { name: draft.name })}
            value={opening}
            onChange={setOpening}
            maxLength={DOSSIER_LIMITS.opening}
            isMultiline
            hint={t.openingHint}
          />
          <GoalPicker value={goalType} onChange={setGoalType} />
          <ModePicker value={mode} onChange={setMode} />
          <ChannelPicker value={channel} onChange={setChannel} />
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => void handleStart()} disabled={busy !== null} className={PRIMARY_BUTTON}>
              {busy === 'start' ? dict.common.openingRehearsal : t.start}
            </button>
            {isLoggedIn && (
              <button type="button" onClick={() => void handleSave()} disabled={busy !== null || savedName !== null} className={SECONDARY_BUTTON}>
                {busy === 'save' ? dict.common.saving : savedName ? dict.common.savedToPeopleShort : dict.common.saveToPeople}
              </button>
            )}
            {savedName && (
              <p role="status" className="text-center text-sm text-ink-muted">
                {fill(dict.common.savedToPeople, { name: savedName })}
              </p>
            )}
          </div>
        </>
      )}

      {isEditing && draft && (
        <DossierEditorSheet
          title={fill(t.editTitle, { name: draft.name })}
          initial={draft}
          isNew
          submitLabel={dict.common.done}
          onSubmit={(next) => {
            setDraft(next)
            setSavedName(null)
            setIsEditing(false)
          }}
          onClose={() => setIsEditing(false)}
        />
      )}
    </div>
  )
}
