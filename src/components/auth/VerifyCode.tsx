import { useEffect, useRef, useState, type FormEvent } from 'react'
import { codeError, passwordError } from '../../../shared/account'
import { ACCOUNT, type CodeSentResponse, type Me } from '../../../shared/contract'
import { resendCode, resetPassword, verifyEmail } from '../../lib/api'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import ScreenHeader from '../ScreenHeader'
import TextField from './TextField'

interface Props {
  purpose: 'register' | 'reset'
  pending: CodeSentResponse
  onVerified: (user: Me) => void
  onChangeEmail: () => void
}

const COPY = {
  register: { sentTo: 'Mã 6 số đã gửi tới', submit: 'Xác nhận', sending: 'Đang xác nhận…' },
  // Không khẳng định email có tài khoản, để người lạ không dò được
  reset: { sentTo: 'Nếu email có tài khoản, mã 6 số đã gửi tới', submit: 'Đặt lại mật khẩu', sending: 'Đang đặt lại…' },
}

const formatCountdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Đếm ngược theo đồng hồ, không theo số nhịp: chuyển sang app email rồi quay lại vẫn đúng. */
function useCountdown(initialSeconds: number) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + initialSeconds * 1000)
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds)
  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [endsAt])
  return { secondsLeft, restart: (seconds: number) => setEndsAt(Date.now() + seconds * 1000) }
}

export default function VerifyCode({ purpose, pending, onVerified, onChangeEmail }: Props) {
  const isReset = purpose === 'reset'
  const copy = COPY[purpose]
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ code?: string; password?: string }>({})
  const [notice, setNotice] = useState('')
  const [isSending, setIsSending] = useState(false)
  const { secondsLeft, restart } = useCountdown(pending.resendAfterSeconds)
  const codeRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function submit(fullCode: string) {
    if (isSending) return
    const badCode = codeError(fullCode) ?? undefined
    const badPassword = (isReset && passwordError(password)) || undefined
    setErrors({ code: badCode, password: badPassword })
    setNotice('')
    if (badCode) return codeRef.current?.focus()
    if (badPassword) return passwordRef.current?.focus()

    setIsSending(true)
    const { pendingId } = pending
    try {
      const { user } = isReset
        ? await resetPassword({ pendingId, code: fullCode, password })
        : await verifyEmail({ pendingId, code: fullCode })
      onVerified(user)
    } catch (err) {
      setIsSending(false)
      const field = hasStatus(err, 400) && err.field === 'password' ? 'password' : 'code'
      if (hasStatus(err, 400) && err.field === 'code') setCode('') // mã sai thì gõ lại, mật khẩu giữ nguyên
      setErrors({ [field]: errorMessage(err) })
      ;(field === 'password' ? passwordRef : codeRef).current?.focus()
    }
  }

  function handleCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, ACCOUNT.CODE_LENGTH) // dán "482 019" cũng được
    setCode(digits)
    setErrors((e) => ({ ...e, code: undefined }))
    if (!isReset && digits.length === ACCOUNT.CODE_LENGTH) void submit(digits)
  }

  async function handleResend() {
    setErrors({})
    setNotice('')
    try {
      const next = await resendCode(pending.pendingId)
      restart(next.resendAfterSeconds)
      setCode('')
      setNotice('Đã gửi mã mới')
      codeRef.current?.focus()
    } catch (err) {
      if (hasStatus(err, 429) && err.retryAfterSeconds) restart(err.retryAfterSeconds)
      setErrors({ code: errorMessage(err) })
    }
  }

  const activeBox = Math.min(code.length, ACCOUNT.CODE_LENGTH - 1)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submit(code)
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-6 px-4 pt-3 pb-8">
      <ScreenHeader backLabel="Quay lại" onBack={onChangeEmail} />

      <div className="flex flex-col items-center gap-2 text-center">
        <span aria-hidden="true" className="grid size-20 place-items-center rounded-chip bg-primary-soft text-5xl">
          📩
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-ink">Kiểm tra email</h1>
        <p className="text-base text-ink-muted">
          {copy.sentTo} <strong className="wrap-anywhere text-ink">{pending.email}</strong>
        </p>
        <button type="button" onClick={onChangeEmail} className={TEXT_BUTTON}>
          Đổi email
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          {/* Một ô nhập thật phủ lên 6 ô vẽ: dán cả mã và tự điền từ điện thoại đều được */}
          <div className="group relative">
            <input
              ref={codeRef}
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
              aria-label="Mã 6 số"
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? 'code-error' : undefined}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              className="absolute inset-0 z-10 w-full cursor-text opacity-0"
            />
            <div aria-hidden="true" className="grid grid-cols-6 gap-2">
              {Array.from({ length: ACCOUNT.CODE_LENGTH }, (_, i) => (
                <span
                  key={i}
                  className={`grid h-14 place-items-center rounded-input border-2 bg-card text-xl font-bold text-ink ${
                    errors.code ? 'border-danger' : 'border-field'
                  } ${i === activeBox ? 'group-focus-within:border-primary group-focus-within:ring-4 group-focus-within:ring-primary-soft' : ''}`}
                >
                  {code[i]}
                </span>
              ))}
            </div>
          </div>
          {errors.code && (
            <p id="code-error" role="alert" className="text-center text-sm font-semibold text-danger">
              ⚠️ {errors.code}
            </p>
          )}
        </div>

        {isReset && (
          <TextField
            ref={passwordRef}
            label="Mật khẩu mới"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(value) => {
              setPassword(value)
              setErrors((e) => ({ ...e, password: undefined }))
            }}
            error={errors.password}
            hint={`Ít nhất ${ACCOUNT.PASSWORD_MIN} ký tự`}
          />
        )}

        <button type="submit" disabled={isSending} className={PRIMARY_BUTTON}>
          {isSending ? copy.sending : copy.submit}
        </button>
      </form>

      <div className="flex flex-col items-center gap-1 text-center">
        <button type="button" onClick={handleResend} disabled={secondsLeft > 0} className={TEXT_BUTTON}>
          {secondsLeft > 0 ? `Gửi lại mã sau ${formatCountdown(secondsLeft)}` : 'Gửi lại mã'}
        </button>
        <p className="text-sm text-ink-muted">Không thấy email? Xem thử mục Spam.</p>
        <p aria-live="polite" className="min-h-5 text-sm font-semibold text-emotion-happy">
          {notice}
        </p>
      </div>
    </main>
  )
}
