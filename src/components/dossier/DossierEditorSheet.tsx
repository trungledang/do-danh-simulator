import { useState, type FormEvent } from 'react'
import type { DossierInput } from '../../../shared/contract'
import { errorMessage } from '../../lib/apiError'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { normalizeDossier, validateDossier } from '../../lib/dossierForm'
import Sheet from '../Sheet'
import DossierForm from './DossierForm'
import { useDictionary, useUiLang } from '../../lib/uiLang'

interface Props {
  title: string
  initial: DossierInput
  /** sửa hồ sơ đã lưu có điều thầm mong đang ẩn */
  hasHiddenWish?: boolean
  /** hồ sơ mới: điều thầm mong bỏ trống thì gửi null */
  isNew?: boolean
  submitLabel: string
  /** lưu lên server hoặc áp vào bản nháp; ném lỗi thì giữ sheet mở và báo lỗi */
  onSubmit: (input: DossierInput) => Promise<void> | void
  onClose: () => void
}

/** Sửa hồ sơ trong Sheet: kiểm ô bắt buộc trước khi gửi, lỗi server hiện ngay trên nút. */
export default function DossierEditorSheet({ title, initial, hasHiddenWish, isNew, submitLabel, onSubmit, onClose }: Props) {
  const uiLang = useUiLang()
  const dict = useDictionary()
  const [value, setValue] = useState<DossierInput>(initial)
  const [errors, setErrors] = useState<{ name?: string; age?: string }>({})
  const [serverError, setServerError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const formId = 'dossier-editor-form'

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const problem = validateDossier(value, uiLang)
    if (problem) {
      setErrors({ [problem.field]: problem.message })
      return
    }
    setErrors({})
    setServerError('')
    const input = normalizeDossier(value)
    if (isNew && input.secretWish === '') input.secretWish = null
    setIsSaving(true)
    try {
      await onSubmit(input)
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
            {isSaving ? dict.common.saving : submitLabel}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate>
        <DossierForm value={value} onChange={setValue} hasHiddenWish={hasHiddenWish} errors={errors} />
      </form>
    </Sheet>
  )
}
