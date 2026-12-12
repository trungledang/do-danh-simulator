import { useEffect, useState } from 'react'
import type { Me, Scenario } from '../shared/contract'
import AuthScreen, { type AuthMode } from './components/auth/AuthScreen'
import WelcomeScreen from './components/auth/WelcomeScreen'
import ChatScreen, { type GameResult } from './components/ChatScreen'
import PlayerBadge from './components/PlayerBadge'
import ResultScreen from './components/ResultScreen'
import ScenarioPicker from './components/ScenarioPicker'
import { getMe, logout } from './lib/api'
import { errorMessage } from './lib/apiError'
import { forgetGuest, hasChosenGuest, rememberGuest } from './lib/guestChoice'

// Các màn bằng useState, không router (CLAUDE.md).
type Screen =
  | { name: 'loading' | 'welcome' | 'pick' }
  | { name: 'auth'; mode: AuthMode; notice?: string }
  | { name: 'chat'; scenario: Scenario; round: number }
  | { name: 'result'; scenario: Scenario; round: number; result: GameResult }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'loading' })
  const [user, setUser] = useState<Me | null>(null)
  const [hasAccounts, setHasAccounts] = useState(false)
  const [alert, setAlert] = useState('')

  useEffect(() => {
    getMe()
      .then((me) => {
        setUser(me.user)
        setHasAccounts(me.accountsEnabled)
        setScreen({ name: me.user || !me.accountsEnabled || hasChosenGuest() ? 'pick' : 'welcome' })
      })
      .catch(() => setScreen({ name: 'pick' })) // phần tài khoản hỏng thì vẫn chơi được như khách
  }, [])

  function goToPick() {
    setAlert('')
    setScreen({ name: 'pick' })
  }

  function playAsGuest() {
    rememberGuest()
    goToPick()
  }

  function goToAuth(mode: AuthMode, notice?: string) {
    setAlert('')
    setScreen({ name: 'auth', mode, notice })
  }

  function handleSignedIn(me: Me) {
    setUser(me)
    goToPick()
  }

  const play = (scenario: Scenario) => setScreen({ name: 'chat', scenario, round: 'round' in screen ? screen.round + 1 : 0 })

  async function handleLogout() {
    try {
      await logout()
    } catch (err) {
      return setAlert(errorMessage(err)) // chưa thoát thật thì không được giả vờ là đã thoát
    }
    forgetGuest()
    setUser(null)
    setAlert('')
    setScreen({ name: 'welcome' })
  }

  function renderScreen() {
    switch (screen.name) {
      case 'loading':
        return (
          <div role="status" aria-label="Đang mở game" className="mx-auto flex w-full max-w-[480px] flex-col gap-4 px-4 py-6">
            <div className="mx-auto mb-4 h-16 w-64 rounded-card bg-surface-high motion-safe:animate-pulse" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 rounded-card bg-surface-high motion-safe:animate-pulse" />
            ))}
          </div>
        )
      case 'welcome':
        return (
          <WelcomeScreen
            onRegister={() => goToAuth('register')}
            onLogin={() => goToAuth('login')}
            onPlayAsGuest={playAsGuest}
          />
        )
      case 'auth':
        return (
          <AuthScreen
            initialMode={screen.mode}
            notice={screen.notice}
            onSignedIn={handleSignedIn}
            onBack={() => setScreen({ name: hasChosenGuest() ? 'pick' : 'welcome' })}
            onPlayAsGuest={playAsGuest}
          />
        )
      case 'pick':
        return (
          <ScenarioPicker
            onSelect={(scenario) => play(scenario)}
            playerBadge={
              hasAccounts && <PlayerBadge user={user} onLogin={() => goToAuth('login')} onLogout={() => void handleLogout()} />
            }
          />
        )
      case 'chat':
        return (
          <ChatScreen
            key={screen.round}
            scenario={screen.scenario}
            onBack={goToPick}
            onFinish={(result) => setScreen({ name: 'result', scenario: screen.scenario, round: screen.round, result })}
          />
        )
      case 'result':
        return (
          <ResultScreen
            scenario={screen.scenario}
            result={screen.result}
            onReplay={() => play(screen.scenario)}
            onPick={goToPick}
            onRegister={hasAccounts && !user ? () => goToAuth('register') : undefined}
          />
        )
    }
  }

  return (
    <>
      {renderScreen()}
      {alert && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-4 z-30 mx-auto max-w-[448px] rounded-card bg-emotion-furious-soft px-4 py-3 text-center text-sm font-semibold text-emotion-furious shadow-card"
        >
          ⚠️ {alert}
        </p>
      )}
    </>
  )
}

export default App
