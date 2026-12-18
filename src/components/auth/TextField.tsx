import { useId, useState, type InputHTMLAttributes, type Ref } from 'react'
import { uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'className'> {
  label: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  ref?: Ref<HTMLInputElement>
}

/** Ô nhập có nhãn, gợi ý và lỗi ngay bên dưới. type="password" thì có nút hiện/ẩn. */
export default function TextField({ label, onChange, error, hint, ref, type = 'text', ...input }: Props) {
  const id = useId()
  const t = uiText(useUiLang()).account.auth
  const [isRevealed, setIsRevealed] = useState(false)
  const isPassword = type === 'password'
  const description = error ?? hint

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-base font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={id}
          ref={ref}
          type={isPassword && isRevealed ? 'text' : type}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={description ? `${id}-note` : undefined}
          className={`min-h-12 w-full rounded-input border-2 bg-card px-4 text-base text-ink outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary-soft ${
            isPassword ? 'pr-16' : ''
          } ${error ? 'border-danger' : 'border-field'}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setIsRevealed((v) => !v)}
            aria-label={isRevealed ? t.hidePassword : t.showPassword}
            className="absolute inset-y-1 right-1 min-w-14 rounded-input text-sm font-semibold text-primary transition-colors hover:bg-primary-soft"
          >
            {isRevealed ? t.hide : t.show}
          </button>
        )}
      </div>
      {description && (
        <p id={`${id}-note`} className={`text-sm ${error ? 'font-semibold text-danger' : 'text-ink-muted'}`}>
          {error ? `⚠️ ${error}` : hint}
        </p>
      )}
    </div>
  )
}
