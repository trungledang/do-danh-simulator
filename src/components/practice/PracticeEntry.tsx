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

export default function PracticeEntry({ isLoggedIn, onQuickCreate, onImport, onPeople, onPresend, localHistory, onPlaybook, onNotebook, uiLang: uiLangProp }: Props) {
  const contextLang = useUiLang()
  const uiLang = uiLangProp ?? contextLang
  const dict = uiText(uiLang)
  const lab = labText(uiLang)
  const text = dict.practiceUi.entry
  const shortcuts = [
    { title: text.presendTitle, hint: text.presendHint, onClick: onPresend },
    ...(onPlaybook ? [{ title: lab.playbook.entryTitle, hint: lab.playbook.entryHint, onClick: onPlaybook }] : []),
    ...(onNotebook ? [{ title: lab.notebook.entryTitle, hint: lab.notebook.entryHint, onClick: onNotebook }] : []),
  ]
  const saved = [
    ...(isLoggedIn ? [{ emoji: '👥', title: text.peopleTitle, hint: text.peopleHint, onClick: onPeople }] : []),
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
  ]
  return (
    <section aria-labelledby="practice-title" className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-card">
      <h2 id="practice-title" className="text-xl font-bold text-ink">{text.title}</h2>
      <div className="grid grid-cols-2 gap-2">
        {[
          { emoji: '✍️', title: text.quickTitle, hint: text.quickHint, onClick: onQuickCreate },
          { emoji: '📸', title: text.importTitle, hint: text.importHint, onClick: onImport },
        ].map((item, i) => (
          <button type="button" key={item.title} onClick={item.onClick} title={item.hint}
            className={`flex min-h-24 flex-col items-start gap-2 rounded-input px-3 py-3 text-left font-bold text-balance shadow-press transition-colors active:translate-y-1 active:shadow-none ${
              i === 0 ? 'bg-primary text-on-primary hover:bg-primary-hover' : 'bg-primary-soft text-primary hover:bg-primary-soft-hover'
            }`}>
            <span aria-hidden="true" className="text-2xl">{item.emoji}</span>
            {item.title}
          </button>
        ))}
      </div>
      <div className="flex items-stretch divide-x divide-track">
        {shortcuts.map((r) => (
          <button type="button" key={r.title} onClick={r.onClick} title={r.hint}
            className="min-h-11 min-w-0 flex-1 px-1 text-sm font-semibold text-balance text-primary hover:underline">
            {r.title}<span className="sr-only"> {r.hint}</span>
          </button>
        ))}
      </div>
      {saved.length > 0 && <ul className="flex flex-col gap-2">
        {saved.map((r) => (
          <li key={r.title}>
            <button type="button" onClick={r.onClick} className="flex min-h-11 w-full items-center gap-3 rounded-input bg-surface-low p-2 text-left hover:bg-primary-soft">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-input bg-primary-soft text-xl">
                {r.emoji}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-base font-semibold break-words text-ink">{r.title}</span>
                <span className="text-sm text-ink-muted">{r.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>}
    </section>
  )
}
