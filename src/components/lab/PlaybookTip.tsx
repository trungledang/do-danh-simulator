import type { PlaybookCard } from '../../../shared/contract'
import { labText, type UiLang } from '../../i18n'
import { ICON_BUTTON } from '../../lib/buttonStyles'

interface Props {
  card: PlaybookCard
  uiLang?: UiLang
  onDismiss: () => void
}

/** Mẹo nhỏ trên ô nhập khi vào phòng tập từ "Thử áp dụng": nhắc câu đỉnh của thẻ, ẩn được. */
export default function PlaybookTip({ card, uiLang = 'vi', onDismiss }: Props) {
  const t = labText(uiLang)
  const text = card[uiLang]
  return (
    <aside aria-label={t.playbook.tipTitle} className="mx-4 mb-2 flex items-start gap-2 rounded-card bg-surface-low py-1 pr-1 pl-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-2">
        <p className="text-sm font-semibold text-ink">
          <span aria-hidden="true">💡 </span>
          {t.playbook.tipTitle}: {text.title}
        </p>
        <p className="text-sm text-ink-muted">
          <span className="font-semibold text-emotion-happy">
            <span aria-hidden="true">✓ </span>
            {t.playbook.good}:
          </span>{' '}
          {text.good}
        </p>
      </div>
      <button type="button" onClick={onDismiss} aria-label={t.playbook.tipDismiss} className={ICON_BUTTON}>
        ✕
      </button>
    </aside>
  )
}
