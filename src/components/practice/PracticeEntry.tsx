import type { GameSettings } from '../../../shared/contract'
import { fill, labText, uiText, type UiLang } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  /** "Người quen của bạn" chỉ có khi đã đăng nhập */
  isLoggedIn: boolean
  onQuickCreate: () => void
  onImport: () => void
  onPeople: () => void
  /** v3.0 W3: kiểm tra tin nháp trước khi gửi thật */
  onPresend: () => void
  /** W4 (F65): có phiên tập lưu trên máy này thì thêm hàng "Lịch sử luyện tập trên máy này" */
  localHistory?: { count: number; ttlHours: GameSettings['localTtlHours']; onOpen: () => void }
  /** v3.0 W4: mở Sheet "Thẻ chiêu 30 giây" */
  onPlaybook?: () => void
  /** v3.0 W4: sổ tay (khách mở được, thấy lời mời đăng nhập) */
  onNotebook?: () => void
  uiLang?: UiLang
}

const ROW =
  'flex min-h-14 w-full items-center gap-3 rounded-card bg-card px-4 py-3 text-left ring-primary transition hover:ring-2 focus-visible:outline-2 focus-visible:outline-primary'

/** Lối vào phòng tập v3 ở màn chọn kịch bản: một khối nhẹ, không tranh điểm nhấn với thẻ kịch bản. */
export default function PracticeEntry({ isLoggedIn, onQuickCreate, onImport, onPeople, onPresend, localHistory, onPlaybook, onNotebook, uiLang: uiLangProp }: Props) {
  const contextLang = useUiLang()
  const uiLang = uiLangProp ?? contextLang
  const dict = uiText(uiLang)
  const lab = labText(uiLang)
  const rows = [
    { emoji: '✍️', title: 'Tạo nhanh bằng một câu', hint: 'Tả người đó là ai, đang giận vì gì', onClick: onQuickCreate },
    { emoji: '📸', title: 'Nhập ảnh chụp đoạn chat', hint: 'Tập tiếp đúng cuộc nói chuyện đang dở', onClick: onImport },
    ...(isLoggedIn ? [{ emoji: '👥', title: 'Người quen của bạn', hint: 'Hồ sơ đã lưu để tập nhiều lần', onClick: onPeople }] : []),
    { emoji: '🔍', title: 'Kiểm tra tin trước khi gửi', hint: 'Dán tin nháp, xem người nhận sẽ thấy sao', onClick: onPresend },
    ...(localHistory && localHistory.count > 0
      ? [
          {
            emoji: '🕘',
            title: dict.privacy.historyTitle,
            hint: fill(dict.privacy.historyHint, { count: localHistory.count, ttl: dict.settings.localTtl.options[localHistory.ttlHours] }),
            onClick: localHistory.onOpen,
          },
        ]
      : []),
    ...(onPlaybook ? [{ emoji: '🃏', title: lab.playbook.entryTitle, hint: lab.playbook.entryHint, onClick: onPlaybook }] : []),
    ...(onNotebook ? [{ emoji: '📒', title: lab.notebook.entryTitle, hint: lab.notebook.entryHint, onClick: onNotebook }] : []),
  ]
  return (
    <section aria-labelledby="practice-title" className="flex flex-col gap-3 rounded-card bg-surface-low p-4">
      <div className="flex flex-col gap-1">
        <h2 id="practice-title" className="text-xl font-bold text-ink">
          Tập với người thật
        </h2>
        <p className="text-sm text-ink-muted">Tập trước khi nhắn thật, với đúng người bạn đang cần làm lành.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.title}>
            <button type="button" onClick={r.onClick} className={ROW}>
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
    </section>
  )
}
