import { SCENARIOS } from '../../../shared/scenarios'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../lib/buttonStyles'
import { useDictionary } from '../../lib/uiLang'

interface Props {
  onRegister: () => void
  onLogin: () => void
  onPlayAsGuest: () => void
}

// Ba tin nhắn giận dỗi thật trong game, nghiêng mỗi cái một kiểu: thấy ngay mình sắp phải dỗ ai.
const MESSAGES = [
  { partnerName: 'Linh', tilt: '-rotate-2', avatar: 'bg-primary-soft', delay: '0ms' },
  { partnerName: 'Mẹ', tilt: 'rotate-2', avatar: 'bg-emotion-angry-soft', delay: '250ms' },
  { partnerName: 'Khánh', tilt: '-rotate-1', avatar: 'bg-surface-high', delay: '500ms' },
]

export default function WelcomeScreen({ onRegister, onLogin, onPlayAsGuest }: Props) {
  const t = useDictionary()
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col overflow-x-clip px-4 pt-10 pb-6">
      <header className="flex flex-col items-center gap-1 text-center">
        {/* tên game giữ nguyên ở mọi ngôn ngữ (F67) */}
        <h1 lang="vi" className="text-3xl font-extrabold tracking-tight text-primary">
          Dỗ Dành Simulator
        </h1>
        <p className="text-base font-semibold text-ink-muted">{t.common.tagline}</p>
      </header>

      <ul aria-label={t.game.welcome.someoneIsUpset} className="my-auto flex flex-col gap-3 py-8">
        {MESSAGES.map(({ partnerName, tilt, avatar, delay }) => {
          const scenario = SCENARIOS.find((s) => s.partnerName === partnerName)
          if (!scenario) return null
          return (
            <li
              key={partnerName}
              style={{ animationDelay: delay }}
              className={`flex items-center gap-3 rounded-card bg-card p-4 shadow-card motion-safe:animate-message-in ${tilt}`}
            >
              <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-chip text-xl ${avatar}`}>
                {scenario.emoji}
              </span>
              <p lang="vi" className="line-clamp-2 text-base text-ink">
                <strong>{partnerName}:</strong> {scenario.opening}
              </p>
            </li>
          )
        })}
      </ul>

      <div className="flex flex-col gap-3">
        <button type="button" onClick={onRegister} className={PRIMARY_BUTTON}>
          {t.common.register}
        </button>
        <button type="button" onClick={onLogin} className={SECONDARY_BUTTON}>
          {t.common.login}
        </button>
        <button type="button" onClick={onPlayAsGuest} className="min-h-11 rounded-chip text-base font-semibold text-ink transition-colors hover:bg-surface-high">
          {t.common.playAsGuest}
        </button>
        <p className="text-center text-sm text-ink-muted">{t.game.welcome.guestNote}</p>
      </div>
    </main>
  )
}
