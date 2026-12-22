import { uiText } from '../i18n'
import { PRIMARY_BUTTON } from '../lib/buttonStyles'
import { useUiLang } from '../lib/uiLang'
import Dialog from './Dialog'

interface Props {
  /** bấm nút: đã đọc, không hiện lại trên máy này */
  onAccept: () => void
  /** Esc: đóng lần này, lần mở trang sau hiện lại */
  onClose: () => void
}

/** F79: bản dùng thử công khai dùng AI gói miễn phí. Nói rõ chữ và ảnh đi đâu trước khi người dùng dán chuyện thật. */
export default function DemoNotice({ onAccept, onClose }: Props) {
  const t = uiText(useUiLang()).common.demo
  return (
    <Dialog title={t.title} onClose={onClose}>
      <p className="mt-2 text-base text-ink-muted">{t.intro}</p>
      <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm text-ink">
        <li>{t.sentToAi}</li>
        <li>{t.freeTier}</li>
        <li>{t.noAccount}</li>
        <li>{t.who}</li>
      </ul>
      <button type="button" onClick={onAccept} className={`${PRIMARY_BUTTON} mt-5 w-full`}>
        {t.accept}
      </button>
    </Dialog>
  )
}
