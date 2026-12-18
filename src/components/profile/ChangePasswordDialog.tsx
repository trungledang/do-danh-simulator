import { useRef, useState } from 'react'
import { ACCOUNT } from '../../../shared/contract'
import { fill, uiText } from '../../i18n'
import { passwordErrorText } from '../../lib/accountErrors'
import { changePassword } from '../../lib/api'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { useUiLang } from '../../lib/uiLang'
import TextField from '../auth/TextField'
import IdentityDialog from './IdentityDialog'

interface Props {
  googleClientId?: string
  onChanged: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function ChangePasswordDialog({ onChanged, ...rest }: Props) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const t = dict.account.profile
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
      title={t.changePassword}
      submitLabel={t.changePassword}
      submittingLabel={t.changing}
      submitStyle={PRIMARY_BUTTON}
      cancelLabel={t.keepPassword}
      googleLabel={t.changeGoogle}
      canSubmit={() => {
        const message = passwordErrorText(password, uiLang)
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
        label={dict.account.verify.newPassword}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          setError('')
        }}
        error={error}
        hint={fill(t.newPasswordHint, { min: ACCOUNT.PASSWORD_MIN })}
      />
    </IdentityDialog>
  )
}
