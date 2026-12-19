import { labText, uiText, type UiLang } from '../../i18n'
import Sheet from '../Sheet'

interface Props {
  uiLang?: UiLang
  /** đã có ít nhất một lượt và không đang chờ nhân vật: mới phân tích được */
  canAnalyze: boolean
  onAnalyze: () => void
  onDraft?: () => void
  /** có thì hiện dòng "Thẻ chiêu 30 giây" */
  onNotebook?: () => void
  onOpenPlaybook?: () => void
  onClose: () => void
}

const ROW =
  'flex min-h-14 w-full items-center gap-3 rounded-card bg-card px-4 py-3 text-left ring-primary transition enabled:hover:ring-2 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60'

/** Công cụ trong phòng tập (v3.0 W4): mở trong Sheet để màn chat vẫn là một cột. */
export default function LabToolsSheet({ uiLang = 'vi', canAnalyze, onAnalyze, onDraft, onOpenPlaybook, onNotebook, onClose }: Props) {
  const t = labText(uiLang).tools
  const notebook = labText(uiLang).notebook
  const rows = [
    ...(onDraft ? [{ emoji: '✍️', title: uiText(uiLang).practiceUi.presend.latest, hint: uiText(uiLang).practiceUi.presend.fromPractice, onClick: onDraft, isDisabled: false }] : []),
    { emoji: '🔬', title: t.autopsy, hint: canAnalyze ? t.autopsyHint : t.autopsyNeedsTurn, onClick: onAnalyze, isDisabled: !canAnalyze },
    ...(onOpenPlaybook ? [{ emoji: '🃏', title: t.playbook, hint: t.playbookHint, onClick: onOpenPlaybook, isDisabled: false }] : []),
    ...(onNotebook ? [{ emoji: '📒', title: notebook.entryTitle, hint: notebook.entryHint, onClick: onNotebook, isDisabled: false }] : []),
  ]
  return (
    <Sheet title={t.title} onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.title}>
            <button type="button" onClick={r.onClick} disabled={r.isDisabled} className={ROW}>
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-input bg-primary-soft text-xl">
                {r.emoji}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-base font-semibold text-ink">{r.title}</span>
                <span className="text-sm text-ink-muted">{r.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
