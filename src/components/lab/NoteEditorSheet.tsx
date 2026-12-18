import { useId, useState, type FormEvent } from 'react'
import { NOTE_LIMITS, type Dossier, type NoteInput, type NoteKind } from '../../../shared/contract'
import { labText, type UiLang } from '../../i18n'
import { errorMessage } from '../../lib/apiError'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { parseTags } from '../../lib/labNotes'
import CountedField from '../dossier/CountedField'
import ChoiceGroup from '../settings/ChoiceGroup'
import Sheet from '../Sheet'

interface Props {
  title: string
  initial: NoteInput
  /** hồ sơ của chính người này, để gắn ghi chú với một người quen */
  dossiers: readonly Dossier[]
  submitLabel: string
  uiLang?: UiLang
  /** lưu lên server; ném lỗi thì sheet giữ nguyên nội dung và báo lỗi */
  onSubmit: (input: NoteInput) => Promise<void>
  onClose: () => void
}

const KINDS: readonly NoteKind[] = ['insight', 'phrase', 'playbook_pin']
/** đủ chỗ cho 5 nhãn 24 ký tự kèm dấu phẩy và khoảng trắng */
const TAGS_MAX_LENGTH = NOTE_LIMITS.tags * (NOTE_LIMITS.tag + 2)

/** Tạo hoặc sửa một ghi chú trong sổ tay (v3.0 W4, F66). */
export default function NoteEditorSheet({ title, initial, dossiers, submitLabel, uiLang = 'vi', onSubmit, onClose }: Props) {
  const t = labText(uiLang)
  const [kind, setKind] = useState<NoteKind>(initial.kind)
  const [noteTitle, setNoteTitle] = useState(initial.title)
  const [content, setContent] = useState(initial.content)
  const [tags, setTags] = useState(initial.tags.join(', '))
  const [dossierId, setDossierId] = useState(initial.dossierId ?? '')
  const [errors, setErrors] = useState<{ title?: string; content?: string }>({})
  const [serverError, setServerError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const formId = useId()
  const dossierFieldId = useId()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const next = {
      title: noteTitle.trim() ? undefined : t.notebook.titleRequired,
      content: content.trim() ? undefined : t.notebook.contentRequired,
    }
    setErrors(next)
    if (next.title || next.content) return
    setServerError('')
    setIsSaving(true)
    try {
      await onSubmit({ kind, title: noteTitle.trim(), content: content.trim(), tags: parseTags(tags), dossierId: dossierId || null })
    } catch (err) {
      setServerError(errorMessage(err))
      setIsSaving(false)
    }
  }

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <>
          {serverError && (
            <p role="alert" className="rounded-input bg-emotion-furious-soft px-4 py-2 text-sm font-semibold text-emotion-furious">
              ⚠️ {serverError}
            </p>
          )}
          <button type="submit" form={formId} disabled={isSaving} className={PRIMARY_BUTTON}>
            {submitLabel}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <ChoiceGroup label={t.notebook.kind} value={kind} options={KINDS.map((k) => ({ value: k, label: t.noteKinds[k] }))} onChange={setKind} />
        <CountedField label={t.notebook.noteTitle} value={noteTitle} onChange={setNoteTitle} maxLength={NOTE_LIMITS.title} error={errors.title} isRequired />
        <CountedField
          label={t.notebook.content}
          value={content}
          onChange={setContent}
          maxLength={NOTE_LIMITS.content}
          isMultiline
          error={errors.content}
          isRequired
        />
        <CountedField label={t.notebook.tags} value={tags} onChange={setTags} maxLength={TAGS_MAX_LENGTH} hint={t.notebook.tagsHint} />
        {dossiers.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={dossierFieldId} className="text-base font-semibold text-ink">
              {t.notebook.dossier}
            </label>
            <select
              id={dossierFieldId}
              value={dossierId}
              onChange={(e) => setDossierId(e.target.value)}
              className="min-h-12 w-full rounded-input border-2 border-field bg-card px-4 text-base text-ink outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary-soft"
            >
              <option value="">{t.notebook.noDossier}</option>
              {dossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.avatar ? `${d.avatar} ${d.name}` : d.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </form>
    </Sheet>
  )
}
