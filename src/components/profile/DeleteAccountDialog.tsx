import { deleteAccount } from '../../lib/api'
import { DANGER_BUTTON } from '../../lib/buttonStyles'
import IdentityDialog from './IdentityDialog'

interface Props {
  googleClientId?: string
  onDeleted: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function DeleteAccountDialog({ onDeleted, ...rest }: Props) {
  return (
    <IdentityDialog
      {...rest}
      title="Xoá tài khoản?"
      submitLabel="Xoá vĩnh viễn"
      submittingLabel="Đang xoá…"
      submitStyle={DANGER_BUTTON}
      cancelLabel="Giữ tài khoản"
      googleLabel="Hoặc xác nhận bằng Google. Chọn xong là tài khoản bị xoá ngay."
      onSubmit={async (proof) => {
        await deleteAccount(proof)
        onDeleted()
      }}
    >
      <p className="text-base text-ink-muted">
        Tên, thành tích, huy hiệu và ván đang dở sẽ bị xoá hẳn, không lấy lại được.
      </p>
    </IdentityDialog>
  )
}
