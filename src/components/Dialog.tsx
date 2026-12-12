import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** Hộp thoại giữa màn, dùng <dialog> có sẵn: tự giữ focus, Esc để đóng, đóng xong focus về nút đã mở. */
export default function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const isGone = useRef(false)
  const titleId = useId()

  useLayoutEffect(() => {
    const dialog = ref.current
    isGone.current = false
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      isGone.current = true
      dialog?.close() // trước khi React gỡ khỏi trang, để trình duyệt kịp trả focus
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (!isGone.current && !ref.current?.open) onClose()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-card bg-card p-6 text-ink backdrop:bg-night/60"
    >
      <h2 id={titleId} className="text-xl font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  )
}
