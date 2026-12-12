import { useEffect, useRef } from 'react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../lib/buttonStyles'

interface Props {
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** Hỏi lại trước việc không hoàn tác được. Dùng <dialog> có sẵn: tự giữ focus, Esc để đóng. */
export default function ConfirmDialog({ title, description, confirmLabel, cancelLabel, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault() // để React gỡ hộp thoại, không cho trình duyệt tự đóng
        onCancel()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-card bg-card p-6 text-ink backdrop:bg-night/60"
    >
      <h2 id="confirm-title" className="text-xl font-bold">
        {title}
      </h2>
      <p className="mt-2 text-base text-ink-muted">{description}</p>
      <div className="mt-5 flex flex-col gap-3">
        <button type="button" onClick={onCancel} className={PRIMARY_BUTTON}>
          {cancelLabel}
        </button>
        <button type="button" onClick={onConfirm} className={SECONDARY_BUTTON}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
