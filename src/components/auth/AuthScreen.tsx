import { useRef, useState, type FormEvent } from 'react'
import { displayNameError, emailError, passwordError } from '../../../shared/account'
import { ACCOUNT, AVATARS, type Avatar, type CodeSentResponse, type Me } from '../../../shared/contract'
import { login, loginWithGoogle, register, requestPasswordReset } from '../../lib/api'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import ScreenHeader from '../ScreenHeader'
import AvatarPicker from './AvatarPicker'
import GoogleButton from './GoogleButton'
import TextField from './TextField'
import VerifyCode from './VerifyCode'

export type AuthMode = 'login' | 'register' | 'forgot'

interface Props {
  initialMode: AuthMode
  /** lý do bị đưa tới đây, ví dụ phiên hết hạn */
  notice?: string
  /** không có = chưa cấu hình Google, ẩn nút */
  googleClientId?: string
  onSignedIn: (user: Me) => void
  onBack: () => void
  onPlayAsGuest: () => void
}

const COPY: Record<AuthMode, { title: string; submit: string; sending: string }> = {
  login: { title: 'Đăng nhập', submit: 'Đăng nhập', sending: 'Đang đăng nhập…' },
  register: { title: 'Tạo tài khoản', submit: 'Gửi mã xác nhận', sending: 'Đang gửi mã…' },
  forgot: { title: 'Quên mật khẩu', submit: 'Gửi mã', sending: 'Đang gửi mã…' },
}

type FieldErrors = { displayName?: string; email?: string; password?: string }

export default function AuthScreen({ initialMode, notice, googleClientId, onSignedIn, onBack, onPlayAsGuest }: Props) {
  const [mode, setMode] = useState(initialMode)
  const [displayName, setDisplayName] = useState('')
  const [avatar, setAvatar] = useState<Avatar>(AVATARS[0])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [codeStep, setCodeStep] = useState<{ purpose: 'register' | 'reset'; pending: CodeSentResponse } | null>(null)
  const displayNameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  function switchMode(next: AuthMode) {
    setMode(next)
    setErrors({})
    setFormError('')
  }

  /** Hiện lỗi dưới từng ô và đưa con trỏ về ô lỗi đầu tiên */
  function showFieldErrors(found: FieldErrors): boolean {
    setErrors(found)
    const first = found.displayName ? displayNameRef : found.email ? emailRef : found.password ? passwordRef : null
    first?.current?.focus()
    return first !== null
  }

  /** Gõ lại ô nào thì bỏ lỗi của ô đó */
  function editField(field: keyof FieldErrors, setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value)
      setErrors((e) => ({ ...e, [field]: undefined }))
    }
  }

  function findPasswordError(): string | undefined {
    if (mode === 'register') return passwordError(password) ?? undefined
    // Đăng nhập không chê mật khẩu ngắn: đúng hay sai để server nói
    return mode === 'login' && password === '' ? 'Nhập mật khẩu' : undefined
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (isSending) return
    setFormError('')
    const hasErrors = showFieldErrors({
      displayName: (mode === 'register' && displayNameError(displayName)) || undefined,
      email: emailError(email) ?? undefined,
      password: findPasswordError(),
    })
    if (hasErrors) return

    setIsSending(true)
    try {
      if (mode === 'login') {
        const res = await login({ email, password })
        if (res.status === 'ok') return onSignedIn(res.user)
        setCodeStep({ purpose: 'register', pending: res.pending })
      } else if (mode === 'register') {
        setCodeStep({ purpose: 'register', pending: await register({ email, password, displayName, avatar }) })
      } else {
        setCodeStep({ purpose: 'reset', pending: await requestPasswordReset(email) })
      }
    } catch (err) {
      const field = hasStatus(err, 400) ? err.field : undefined
      if (field === 'displayName' || field === 'email' || field === 'password') {
        showFieldErrors({ [field]: errorMessage(err) })
      } else setFormError(errorMessage(err))
    } finally {
      setIsSending(false)
    }
  }

  async function handleGoogleCredential(credential: string) {
    setFormError('')
    try {
      const { user } = await loginWithGoogle({ credential })
      onSignedIn(user)
    } catch (err) {
      setFormError(errorMessage(err))
    }
  }

  if (codeStep) {
    return (
      <VerifyCode
        purpose={codeStep.purpose}
        pending={codeStep.pending}
        onVerified={onSignedIn}
        onChangeEmail={() => setCodeStep(null)} // các ô đã gõ vẫn còn
      />
    )
  }

  const copy = COPY[mode]
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-5 px-4 pt-3 pb-8">
      <ScreenHeader title={copy.title} backLabel="Quay lại" onBack={mode === 'forgot' ? () => switchMode('login') : onBack} />

      {notice && (
        <p role="status" className="rounded-card bg-emotion-angry-soft px-4 py-3 text-sm font-semibold text-emotion-angry">
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {mode === 'register' && <AvatarPicker value={avatar} onChange={setAvatar} />}

        <div className="flex flex-col gap-4 rounded-card bg-card p-4 shadow-card">
          {mode === 'forgot' && (
            <p className="text-base text-ink-muted">Nhập email đã đăng ký, game sẽ gửi mã để bạn đặt mật khẩu mới.</p>
          )}
          {mode === 'register' && (
            <TextField
              ref={displayNameRef}
              label="Tên hiển thị"
              autoComplete="nickname"
              maxLength={ACCOUNT.NAME_MAX}
              value={displayName}
              onChange={editField('displayName', setDisplayName)}
              error={errors.displayName}
            />
          )}
          <TextField
            ref={emailRef}
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={editField('email', setEmail)}
            error={errors.email}
            hint={mode === 'register' ? 'Email chỉ dùng để xác nhận và lấy lại mật khẩu.' : undefined}
          />
          {mode !== 'forgot' && (
            <TextField
              ref={passwordRef}
              label="Mật khẩu"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={editField('password', setPassword)}
              error={errors.password}
              hint={mode === 'register' ? `Ít nhất ${ACCOUNT.PASSWORD_MIN} ký tự` : undefined}
            />
          )}
          {mode === 'login' && (
            <button type="button" onClick={() => switchMode('forgot')} className={`-ml-4 self-start ${TEXT_BUTTON}`}>
              Quên mật khẩu?
            </button>
          )}
        </div>

        {formError && (
          <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
            ⚠️ {formError}
          </p>
        )}
        <button type="submit" disabled={isSending} className={PRIMARY_BUTTON}>
          {isSending ? copy.sending : copy.submit}
        </button>
      </form>

      {googleClientId && mode !== 'forgot' && (
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-ink-muted">hoặc</p>
          <GoogleButton clientId={googleClientId} onCredential={(credential) => void handleGoogleCredential(credential)} />
        </div>
      )}

      <div className="flex flex-col items-center">
        {mode !== 'forgot' && (
          <p className="text-base text-ink-muted">
            {mode === 'login' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}
            <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')} className={TEXT_BUTTON}>
              {mode === 'login' ? 'Tạo tài khoản' : 'Đăng nhập'}
            </button>
          </p>
        )}
        <button type="button" onClick={onPlayAsGuest} className={TEXT_BUTTON}>
          Chơi với tư cách khách
        </button>
      </div>
    </main>
  )
}
