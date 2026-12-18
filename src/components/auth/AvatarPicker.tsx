import { useId } from 'react'
import { AVATARS, type Avatar } from '../../../shared/contract'
import { uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  value: Avatar
  onChange: (avatar: Avatar) => void
}

// Dùng radio thật của trình duyệt: có sẵn phím mũi tên và trình đọc màn hình.
export default function AvatarPicker({ value, onChange }: Props) {
  const name = useId()
  const t = uiText(useUiLang()).account.auth
  return (
    <fieldset>
      <legend className="mb-3 text-base font-semibold text-ink">{t.avatar}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(3rem,1fr))] justify-items-center gap-y-2">
        {AVATARS.map((avatar) => (
          <label key={avatar} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              aria-label={t.avatars[avatar]}
              checked={value === avatar}
              onChange={() => onChange(avatar)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="grid size-12 place-items-center rounded-chip border-2 border-transparent bg-card text-2xl shadow-card transition-colors hover:border-outline peer-checked:border-primary peer-checked:hover:border-primary peer-checked:bg-primary-soft peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
            >
              {avatar}
            </span>
            <span
              aria-hidden="true"
              className="absolute -right-1 -bottom-1 hidden size-5 place-items-center rounded-chip bg-primary text-sm font-bold text-on-primary peer-checked:grid"
            >
              ✓
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
