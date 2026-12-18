import { uiText } from '../i18n'
import { TEXT_BUTTON } from '../lib/buttonStyles'
import { useUiLang } from '../lib/uiLang'

interface Props {
  /** ván chat: bỏ qua đoạn dừng để xem màn kết quả ngay */
  onSeeResult?: () => void
}

/**
 * W4 (F64): nhân vật đã block. Khung nhập thành thanh xám bị khoá, như app nhắn tin thật ("diegetic"),
 * thay cho ô nhập và nút Gửi. Nền `locked` có viền `field` để không lẫn vào nền tối (blueprint §6.6).
 */
export default function BlockedComposer({ onSeeResult }: Props) {
  const text = uiText(useUiLang()).chat
  return (
    <div className="flex flex-col items-center gap-1 bg-surface px-4 pt-2 pb-4">
      <p
        role="status"
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-input border border-field bg-locked px-4 py-3 text-center text-base font-semibold text-on-locked"
      >
        <span aria-hidden="true">🚫</span>
        {text.blocked}
      </p>
      {onSeeResult && (
        <button type="button" onClick={onSeeResult} className={TEXT_BUTTON}>
          {text.seeResult}
        </button>
      )}
    </div>
  )
}
