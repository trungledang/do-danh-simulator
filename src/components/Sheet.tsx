import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { ICON_BUTTON } from '../lib/buttonStyles'
import { useDictionary } from '../lib/uiLang'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** vùng nút cố định ở đáy (nút chính của sheet) */
  footer?: ReactNode
  /** chữ cho nút ✕, mặc định "Đóng" theo ngôn ngữ giao diện */
  closeLabel?: string
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Công cụ phụ của phòng tập (so sánh nhánh, sửa hồ sơ, xác nhận ảnh) mở ở đây để màn chat vẫn là một cột.
 * Dưới md: tấm trượt từ đáy lên. Từ md: ngăn kéo bên phải. Dựng trên <dialog> như Dialog.tsx:
 * giữ focus bên trong, Esc hoặc chạm nền để đóng, đóng xong trả focus về nút đã mở.
 */
export default function Sheet({ title, onClose, children, footer, closeLabel }: Props) {
  const defaultCloseLabel = useDictionary().common.close
  const ref = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isGone = useRef(false)
  const titleId = useId()

  useLayoutEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    isGone.current = false
    if (dialog && !dialog.open) dialog.showModal()
    headingRef.current?.focus()
    return () => {
      isGone.current = true
      dialog?.close()
      if (opener?.isConnected) opener.focus() // trình duyệt thường tự trả, jsdom và vài trình duyệt cũ thì không
    }
  }, [])

  function handleKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key === 'Escape') {
      e.preventDefault() // tự đóng qua onClose để React gỡ sheet, không để trình duyệt đóng ngầm
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !ref.current) return
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === headingRef.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={() => {
        if (!isGone.current && !ref.current?.open) onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose() // chạm vào nền mờ
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 flex max-h-[90dvh] w-full max-w-none flex-col rounded-t-card bg-surface p-0 text-ink shadow-card backdrop:bg-night/60 motion-safe:animate-sheet-in md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:max-h-none md:w-[480px] md:rounded-none md:rounded-l-card md:motion-safe:animate-drawer-in"
    >
      <div className="flex items-center gap-2 border-b border-track px-4 py-2">
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="min-w-0 flex-1 text-xl font-bold outline-none">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label={closeLabel ?? defaultCloseLabel} className={ICON_BUTTON}>
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
      {footer && <div className="flex flex-col gap-2 border-t border-track px-4 pt-3 pb-4">{footer}</div>}
    </dialog>
  )
}
