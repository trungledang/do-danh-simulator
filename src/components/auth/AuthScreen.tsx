import { useRef, useState, type FormEvent } from 'react'
import { ACCOUNT, AVATARS, type Avatar, type CodeSentResponse, type Me } from '../../../shared/contract'
import { login, loginWithGoogle, register, requestPasswordReset } from '../../lib/api'
import { fill, uiText } from '../../i18n'
import { displayNameErrorText, emailErrorText, passwordErrorText } from '../../lib/accountErrors'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import type { AuthMode } from '../../lib/routes'
import { useUiLang } from '../../lib/uiLang'
import ScreenHeader from '../ScreenHeader'
import AvatarPicker from './AvatarPicker'
import GoogleButton from './GoogleButton'
import TextField from './TextField'
import VerifyCode from './VerifyCode'

interface Props {
  /** form nào đang mở: App giữ, để khớp với địa chỉ trang */
  mode: AuthMode
  onModeChange: (mode: AuthMode) => void
  /** đang ở bước nhập mã */
  isVerifying: boolean
  onVerifyStart: () => void
  /** lý do bị đưa tới đây, ví dụ phiên hết hạn */
  notice?: string
  /** không có = chưa cấu hình Google, ẩn nút */
  googleClientId?: string
  onSignedIn: (user: Me) => void
  onBack: () => void
  onPlayAsGuest: () => void
}

type AuthText = ReturnType<typeof uiText>['account']['auth']

function copyFor(mode: AuthMode, t: AuthText): { title: string; submit: string; sending: string } {
  if (mode === 'login') return { title: t.loginTitle, submit: t.loginSubmit, sending: t.loginSending }
  if (mode === 'register') return { title: t.registerTitle, submit: t.registerSubmit, sending: t.sendingCode }
  return { title: t.forgotTitle, submit: t.forgotSubmit, sending: t.sendingCode }
}

type FieldErrors = { displayName?: string; email?: string; password?: string }

export default function AuthScreen({
  mode,
  onModeChange,
  isVerifying,
  onVerifyStart,
  notice,
  googleClientId,
  onSignedIn,
  onBack,
  onPlayAsGuest,
}: Props) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const t = dict.account.auth
  const [shownMode, setShownMode] = useState(mode)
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

  // Đổi form (bấm nút hay Back của trình duyệt) thì bỏ lỗi cũ, giữ email và mật khẩu đã gõ
  if (mode !== shownMode) {
    setShownMode(mode)
    setErrors({})
    setFormError('')
  }

  function goToCodeStep(purpose: 'register' | 'reset', pending: CodeSentResponse) {
    setCodeStep({ purpose, pending })
    onVerifyStart()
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
    if (mode === 'register') return passwordErrorText(password, uiLang) ?? undefined
    // Đăng nhập không chê mật khẩu ngắn: đúng hay sai để server nói
    return mode === 'login' && password === '' ? t.errors.passwordEmpty : undefined
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (isSending) return
    setFormError('')
    const hasErrors = showFieldErrors({
      displayName: (mode === 'register' && displayNameErrorText(displayName, uiLang)) || undefined,
      email: emailErrorText(email, uiLang) ?? undefined,
      password: findPasswordError(),
    })
    if (hasErrors) return

    setIsSending(true)
    try {
      if (mode === 'login') {
        const res = await login({ email, password })
        if (res.status === 'ok') return onSignedIn(res.user)
        goToCodeStep('register', res.pending)
      } else if (mode === 'register') {
        goToCodeStep('register', await register({ email, password, displayName, avatar }))
      } else {
        goToCodeStep('reset', await requestPasswordReset(email))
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

  if (isVerifying && codeStep) {
    return (
      <VerifyCode
        key={codeStep.pending.pendingId}
        purpose={codeStep.purpose}
        pending={codeStep.pending}
        onVerified={onSignedIn}
        onChangeEmail={onBack} // các ô đã gõ vẫn còn
      />
    )
  }

  const copy = copyFor(mode, t)
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-5 px-4 pt-3 pb-8">
      <ScreenHeader title={copy.title} backLabel={dict.common.back} onBack={onBack} />

      {notice && (
        <p role="status" className="rounded-card bg-emotion-angry-soft px-4 py-3 text-sm font-semibold text-emotion-angry">
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {mode === 'register' && <AvatarPicker value={avatar} onChange={setAvatar} />}

        <div className="flex flex-col gap-4 rounded-card bg-card p-4 shadow-card">
          {mode === 'forgot' && (
            <p className="text-base text-ink-muted">{t.forgotIntro}</p>
          )}
          {mode === 'register' && (
            <TextField
              ref={displayNameRef}
              label={t.displayName}
              autoComplete="nickname"
              maxLength={ACCOUNT.NAME_MAX}
              value={displayName}
              onChange={editField('displayName', setDisplayName)}
              error={errors.displayName}
            />
          )}
          <TextField
            ref={emailRef}
            label={t.email}
            type="email"
            autoComplete="email"
            value={email}
            onChange={editField('email', setEmail)}
            error={errors.email}
            hint={mode === 'register' ? t.emailHint : undefined}
          />
          {mode !== 'forgot' && (
            <TextField
              ref={passwordRef}
              label={t.password}
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={editField('password', setPassword)}
              error={errors.password}
              hint={mode === 'register' ? fill(t.passwordHint, { min: ACCOUNT.PASSWORD_MIN }) : undefined}
            />
          )}
          {mode === 'login' && (
            <button type="button" onClick={() => onModeChange('forgot')} className={`-ml-4 self-start ${TEXT_BUTTON}`}>
              {t.forgotLink}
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
          <p className="text-sm text-ink-muted">{t.or}</p>
          <GoogleButton clientId={googleClientId} onCredential={(credential) => void handleGoogleCredential(credential)} />
        </div>
      )}

      <div className="flex flex-col items-center">
        {mode !== 'forgot' && (
          <p className="text-base text-ink-muted">
            {mode === 'login' ? t.noAccount : t.hasAccount}
            <button type="button" onClick={() => onModeChange(mode === 'login' ? 'register' : 'login')} className={TEXT_BUTTON}>
              {mode === 'login' ? t.registerTitle : t.loginTitle}
            </button>
          </p>
        )}
        <button type="button" onClick={onPlayAsGuest} className={TEXT_BUTTON}>
          {dict.common.playAsGuest}
        </button>
      </div>
    </main>
  )
}
