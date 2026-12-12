import { useEffect, useRef, useState } from 'react'
import type { Me } from '../../shared/contract'
import { SECONDARY_BUTTON } from '../lib/buttonStyles'

interface Props {
  /** null = khách */
  user: Me | null
  onLogin: () => void
  onLogout: () => void
}

/** Góc người chơi ở màn chọn kịch bản: khách thấy "Đăng nhập", người đã vào thấy avatar và tên. */
export default function PlayerBadge({ user, onLogin, onLogout }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setIsOpen(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setIsOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  if (!user) {
    return (
      <button
        type="button"
        onClick={onLogin}
        className="min-h-11 rounded-chip bg-card px-4 text-sm font-bold text-primary shadow-card transition-colors hover:bg-primary-soft"
      >
        Đăng nhập
      </button>
    )
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-label={`Tài khoản của ${user.displayName}`}
        className="flex min-h-11 items-center gap-2 rounded-chip bg-card py-1 pr-4 pl-1 text-sm font-bold text-ink shadow-card transition-colors hover:bg-primary-soft"
      >
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-chip bg-primary-soft text-xl">
          {user.avatar}
        </span>
        {user.displayName}
      </button>
      {isOpen && (
        <div className="absolute right-0 z-20 mt-2 flex w-64 flex-col gap-3 rounded-card bg-card p-4 text-left shadow-card">
          <p className="text-sm wrap-anywhere text-ink-muted">{user.email}</p>
          <button
            type="button"
            onClick={onLogout}
            className={SECONDARY_BUTTON}
          >
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  )
}
