import type { DossierInput } from '../../../shared/contract'
import { practiceText } from '../../i18n'
import { TEXT_BUTTON } from '../../lib/buttonStyles'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  draft: DossierInput
  onEdit: () => void
}

/** Thẻ tóm tắt nhân vật AI vừa dựng; sửa chi tiết mở DossierEditorSheet. */
export default function DraftPreview({ draft, onEdit }: Props) {
  const uiLang = useUiLang()
  const text = practiceText(uiLang)
  const meta = [draft.roleOrJob, draft.age ? `${draft.age} tuổi` : null, draft.gender, text.commStyles[draft.commStyle].label].filter(Boolean).join(' · ')
  return (
    <section aria-label="Nhân vật sẽ tập cùng" className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-input bg-primary-soft text-2xl">
          {draft.avatar || '🙂'}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-xl font-bold break-words text-ink">{draft.name}</h2>
          {meta && <p className="text-sm text-ink-muted">{meta}</p>}
        </div>
        <button type="button" onClick={onEdit} className={TEXT_BUTTON}>
          Sửa chi tiết
        </button>
      </div>
      {draft.defaultReason && (
        <p className="text-base text-ink">
          <span className="font-semibold">Đang giận vì:</span> {draft.defaultReason}
        </p>
      )}
      {draft.description && <p className="text-sm text-ink-muted">{draft.description}</p>}
      <p className="text-sm text-ink-muted">Độ khó: {text.difficulties[draft.reasonDifficulty]}</p>
    </section>
  )
}
