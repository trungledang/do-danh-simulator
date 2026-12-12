import type { Me } from '../../shared/contract'

interface Props {
  /** null = khách */
  user: Me | null
  onLogin: () => void
  onOpenProfile: () => void
}

const STYLE = 'flex min-h-11 items-center rounded-chip bg-card text-sm font-bold shadow-card transition-colors hover:bg-primary-soft'

/** Góc người chơi ở màn chọn kịch bản: khách thấy "Đăng nhập", người đã vào thấy avatar và tên, bấm để mở hồ sơ. */
export default function PlayerBadge({ user, onLogin, onOpenProfile }: Props) {
  if (!user) {
    return (
      <button type="button" onClick={onLogin} className={`${STYLE} px-4 text-primary`}>
        Đăng nhập
      </button>
    )
  }
  return (
    <button type="button" onClick={onOpenProfile} aria-label={`Hồ sơ của ${user.displayName}`} className={`${STYLE} gap-2 py-1 pr-4 pl-1 text-ink`}>
      <span aria-hidden="true" className="grid size-9 place-items-center rounded-chip bg-primary-soft text-xl">
        {user.avatar}
      </span>
      {user.displayName}
    </button>
  )
}
