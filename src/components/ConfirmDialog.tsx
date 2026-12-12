import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../lib/buttonStyles'
import Dialog from './Dialog'

interface Props {
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** Hỏi lại trước việc không hoàn tác được. Nút an toàn nằm trên và nổi hơn. */
export default function ConfirmDialog({ title, description, confirmLabel, cancelLabel, onConfirm, onCancel }: Props) {
  return (
    <Dialog title={title} onClose={onCancel}>
      <p className="mt-2 text-base text-ink-muted">{description}</p>
      <div className="mt-5 flex flex-col gap-3">
        <button type="button" onClick={onCancel} className={PRIMARY_BUTTON}>
          {cancelLabel}
        </button>
        <button type="button" onClick={onConfirm} className={SECONDARY_BUTTON}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
