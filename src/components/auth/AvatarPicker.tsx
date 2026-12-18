import { useId } from 'react'
import { AVATARS, type Avatar } from '../../../shared/contract'

interface Props {
  value: Avatar
  onChange: (avatar: Avatar) => void
}

const NAMES: Record<Avatar, string> = {
  '🍜': 'Tô phở',
  '😊': 'Mặt cười',
  '🥺': 'Mắt long lanh',
  '🧋': 'Trà sữa',
  '🐱': 'Mèo',
  '🐶': 'Chó',
  '🦊': 'Cáo',
  '🐼': 'Gấu trúc',
  '🍓': 'Dâu tây',
  '🌸': 'Hoa anh đào',
  '🔥': 'Ngọn lửa',
  '💖': 'Trái tim',
}

// Dùng radio thật của trình duyệt: có sẵn phím mũi tên và trình đọc màn hình.
export default function AvatarPicker({ value, onChange }: Props) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-3 text-base font-semibold text-ink">Chọn avatar</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(3rem,1fr))] justify-items-center gap-y-2">
        {AVATARS.map((avatar) => (
          <label key={avatar} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              aria-label={NAMES[avatar]}
              checked={value === avatar}
              onChange={() => onChange(avatar)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="grid size-12 place-items-center rounded-chip border-2 border-transparent bg-card text-2xl shadow-card transition-colors hover:border-outline peer-checked:border-primary peer-checked:bg-primary-soft peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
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
