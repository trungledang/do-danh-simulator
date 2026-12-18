import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Me, StatsResponse } from '../../../shared/contract'
import { BADGES } from '../../../shared/stats'
import { getStats } from '../../lib/api'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON } from '../../lib/buttonStyles'
import { fill, uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'
import ScreenHeader from '../ScreenHeader'
import BadgeList from './BadgeList'
import ChangePasswordDialog from './ChangePasswordDialog'
import CharacterList from './CharacterList'
import DeleteAccountDialog from './DeleteAccountDialog'
import EditProfileDialog from './EditProfileDialog'
import PlayerCard from './PlayerCard'
import RecentGames from './RecentGames'
import StatTiles from './StatTiles'

interface Props {
  user: Me
  onUserChange: (user: Me) => void
  onBack: () => void
  /** về màn chọn kịch bản để chơi */
  onPlay: () => void
  onSessionExpired: () => void
  onLogout: () => void
  onDeleted: () => void
  googleClientId?: string
}

const ROW = 'min-h-14 px-4 text-left text-base font-semibold transition-colors hover:bg-surface-low'

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-ink">{title}</h2>
        {aside && <span className="rounded-chip bg-primary-soft px-3 py-0.5 text-sm font-bold text-primary">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

export default function ProfileScreen({ user, onUserChange, onBack, onPlay, onSessionExpired, onLogout, onDeleted, googleClientId }: Props) {
  const dict = uiText(useUiLang())
  const t = dict.account.profile
  const [data, setData] = useState<StatsResponse | null>(null)
  const [error, setError] = useState('')
  const [openDialog, setOpenDialog] = useState<'edit' | 'password' | 'delete' | null>(null)
  const [notice, setNotice] = useState('')
  const closeDialog = () => setOpenDialog(null)
  const identity = { googleClientId: user.hasGoogle ? googleClientId : undefined, onClose: closeDialog, onSessionExpired }

  const load = useCallback(() => {
    getStats().then(setData, (err: unknown) => {
      if (hasStatus(err, 401)) onSessionExpired()
      else setError(errorMessage(err))
    })
  }, [onSessionExpired])
  useEffect(load, [load])

  function renderStats() {
    if (error)
      return (
        <div className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center shadow-card">
          <p role="alert" className="text-base text-danger">
            {error}
          </p>
          <button
            type="button"
            onClick={() => {
              setError('')
              load()
            }}
            className={PRIMARY_BUTTON}
          >
            {dict.common.retry}
          </button>
        </div>
      )
    if (!data)
      return (
        <div role="status" aria-label={t.loading} className="flex flex-col gap-4">
          {['h-40', 'h-32', 'h-64'].map((height) => (
            <div key={height} className={`rounded-card bg-surface-high motion-safe:animate-pulse ${height}`} />
          ))}
        </div>
      )
    const { stats, badges, recentGames } = data
    return (
      <>
        {stats.played > 0 ? (
          <StatTiles stats={stats} />
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-card bg-primary-soft p-6 text-center">
            <p className="text-base font-semibold text-ink">{t.empty}</p>
            <button type="button" onClick={onPlay} className={PRIMARY_BUTTON}>
              {t.play}
            </button>
          </div>
        )}
        <Section title={t.characters}>
          <CharacterList characters={stats.characters} />
        </Section>
        <Section title={t.badges} aside={fill(t.badgeCount, { earned: badges.length, total: BADGES.length })}>
          <BadgeList earned={badges} />
        </Section>
        {recentGames.length > 0 && (
          <Section title={t.recent}>
            <RecentGames games={recentGames} />
          </Section>
        )}
      </>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-6 px-4 pt-3 pb-8">
      <ScreenHeader title={t.title} backLabel={dict.common.back} onBack={onBack} />
      <PlayerCard user={user} fastestWinTurns={data?.stats.fastestWinTurns ?? null} onEdit={() => setOpenDialog('edit')} />
      {renderStats()}
      <Section title={t.account}>
        <div className="flex flex-col divide-y divide-track overflow-hidden rounded-card bg-card shadow-card">
          <p className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-4 py-2 text-base text-ink">
            {t.email}{' '}
            <span data-content className="wrap-anywhere text-ink-muted">
              {user.email}
            </span>
          </p>
          <button
            type="button"
            onClick={() => {
              setNotice('')
              setOpenDialog('password')
            }}
            className={`${ROW} text-ink`}
          >
            {t.changePassword}
          </button>
          <button type="button" onClick={onLogout} className={`${ROW} text-ink`}>
            {t.logout}
          </button>
          <button type="button" onClick={() => setOpenDialog('delete')} className={`${ROW} text-danger`}>
            {t.deleteAccount}
          </button>
        </div>
        <p aria-live="polite" className="min-h-5 text-sm font-semibold text-emotion-happy">
          {notice}
        </p>
      </Section>

      {openDialog === 'edit' && (
        <EditProfileDialog
          user={user}
          onSaved={(next) => {
            onUserChange(next)
            closeDialog()
          }}
          onClose={closeDialog}
          onSessionExpired={onSessionExpired}
        />
      )}
      {openDialog === 'password' && (
        <ChangePasswordDialog
          {...identity}
          onChanged={() => {
            closeDialog()
            setNotice(t.passwordChanged)
          }}
        />
      )}
      {openDialog === 'delete' && <DeleteAccountDialog {...identity} onDeleted={onDeleted} />}
    </main>
  )
}
