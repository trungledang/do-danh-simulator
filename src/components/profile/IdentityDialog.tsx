import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { IdentityProof } from '../../../shared/contract'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { TEXT_BUTTON } from '../../lib/buttonStyles'
import { uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'
import GoogleButton from '../auth/GoogleButton'
import TextField from '../auth/TextField'
import Dialog from '../Dialog'

interface Props {
  title: string
  /** ô nhập hoặc lời giải thích nằm trên phần xác nhận */
  children?: ReactNode
  submitLabel: string
  submittingLabel: string
  submitStyle: string
  cancelLabel: string
  /** lời dẫn trên nút Google */
  googleLabel: string
  /** có = tài khoản đã nối Google, cho xác nhận bằng Google thay mật khẩu */
  googleClientId?: string
  /** kiểm tra các ô riêng trước khi gọi server; false = đã tự báo lỗi */
  canSubmit?: () => boolean
  onSubmit: (proof: IdentityProof) => Promise<void>
  onFieldError?: (field: string, message: string) => boolean
  onClose: () => void
  onSessionExpired: () => void
}

/** Khung chung cho việc quan trọng: phải nhập lại mật khẩu, hoặc chọn lại đúng tài khoản Google. */
export default function IdentityDialog(props: Props) {
  const { title, children, googleClientId, onSubmit, onClose } = props
  const dict = uiText(useUiLang())
  const [currentPassword, setCurrentPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [formError, setFormError] = useState('')
  const [isSending, setIsSending] = useState(false)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function submit(proof: IdentityProof) {
    setPasswordError('')
    setFormError('')
    if (isSending || props.canSubmit?.() === false) return
    if (proof.currentPassword === '') {
      setPasswordError(dict.account.auth.errors.currentPassword)
      passwordRef.current?.focus()
      return
    }
    setIsSending(true)
    try {
      await onSubmit(proof)
    } catch (err) {
      setIsSending(false)
      if (hasStatus(err, 401)) return props.onSessionExpired()
      const field = hasStatus(err, 400) ? err.field : undefined
      if (field === 'currentPassword') {
        setPasswordError(errorMessage(err))
        passwordRef.current?.focus()
      } else if (!field || !props.onFieldError?.(field, errorMessage(err))) setFormError(errorMessage(err))
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void submit({ currentPassword })
        }}
        noValidate
        className="mt-3 flex flex-col gap-4"
      >
        {children}
        <TextField
          ref={passwordRef}
          label={dict.account.profile.currentPassword}
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(value) => {
            setCurrentPassword(value)
            setPasswordError('')
          }}
          error={passwordError}
        />
        {formError && (
          <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
            ⚠️ {formError}
          </p>
        )}
        <button type="submit" disabled={isSending} className={props.submitStyle}>
          {isSending ? props.submittingLabel : props.submitLabel}
        </button>
        {googleClientId && (
          <div className="flex flex-col gap-2 border-t border-track pt-4">
            <p className="text-center text-sm text-ink-muted">{props.googleLabel}</p>
            <GoogleButton clientId={googleClientId} onCredential={(googleCredential) => void submit({ googleCredential })} />
          </div>
        )}
        <button type="button" onClick={onClose} className={TEXT_BUTTON}>
          {props.cancelLabel}
        </button>
      </form>
    </Dialog>
  )
}
