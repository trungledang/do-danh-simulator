import { useRef, useState } from 'react'
import { passwordError } from '../../../shared/account'
import { ACCOUNT } from '../../../shared/contract'
import { changePassword } from '../../lib/api'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import TextField from '../auth/TextField'
import IdentityDialog from './IdentityDialog'

interface Props {
  googleClientId?: string
  onChanged: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function ChangePasswordDialog({ onChanged, ...rest }: Props) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  function showError(message: string) {
    setError(message)
    ref.current?.focus()
  }

  return (
    <IdentityDialog
      {...rest}
      title="Đổi mật khẩu"
      submitLabel="Đổi mật khẩu"
      submittingLabel="Đang đổi…"
      submitStyle={PRIMARY_BUTTON}
      cancelLabel="Không đổi nữa"
      googleLabel="Chưa từng đặt mật khẩu? Nhập mật khẩu mới ở trên rồi xác nhận bằng Google."
      canSubmit={() => {
        const message = passwordError(password)
        if (message) showError(message)
        return !message
      }}
      onSubmit={async (proof) => {
        await changePassword({ ...proof, password })
        onChanged()
      }}
      onFieldError={(field, message) => {
        if (field !== 'password') return false
        showError(message)
        return true
      }}
    >
      <TextField
        ref={ref}
        label="Mật khẩu mới"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          setError('')
        }}
        error={error}
        hint={`Ít nhất ${ACCOUNT.PASSWORD_MIN} ký tự. Các máy khác sẽ bị đăng xuất.`}
      />
    </IdentityDialog>
  )
}
