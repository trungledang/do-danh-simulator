import { useEffect, useState } from 'react'
import type { Me, SavedGame, Scenario } from '../shared/contract'
import { findScenario } from '../shared/scenarios'
import AuthScreen, { type AuthMode } from './components/auth/AuthScreen'
import WelcomeScreen from './components/auth/WelcomeScreen'
import ChatScreen, { type GameResult } from './components/ChatScreen'
import ConfirmDialog from './components/ConfirmDialog'
import PlayerBadge from './components/PlayerBadge'
import ResultScreen from './components/ResultScreen'
import ResumeCard from './components/ResumeCard'
import ScenarioPicker from './components/ScenarioPicker'
import { getCurrentGame, getMe, logout, startGame } from './lib/api'
import { errorMessage, hasStatus } from './lib/apiError'
import { forgetGuest, hasChosenGuest, rememberGuest } from './lib/guestChoice'

// Các màn bằng useState, không router (CLAUDE.md).
type Screen =
  | { name: 'loading' | 'welcome' | 'pick' }
  | { name: 'auth'; mode: AuthMode; notice?: string }
  | { name: 'chat'; scenario: Scenario; round: number; game?: SavedGame }
  | { name: 'result'; scenario: Scenario; round: number; result: GameResult }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'loading' })
  const [user, setUser] = useState<Me | null>(null)
  const [hasAccounts, setHasAccounts] = useState(false)
  const [googleClientId, setGoogleClientId] = useState<string>()
  const [currentGame, setCurrentGame] = useState<SavedGame | null>(null)
  const [scenarioToConfirm, setScenarioToConfirm] = useState<Scenario | null>(null)
  const [alert, setAlert] = useState('')

  useEffect(() => {
    getMe()
      .then((me) => {
        setUser(me.user)
        setHasAccounts(me.accountsEnabled)
        setGoogleClientId(me.googleClientId)
        setScreen({ name: me.user || !me.accountsEnabled || hasChosenGuest() ? 'pick' : 'welcome' })
      })
      .catch(() => setScreen({ name: 'pick' })) // phần tài khoản hỏng thì vẫn chơi được như khách
  }, [])

  // Mỗi lần về màn chọn thì hỏi lại server: ván có thể vừa xong ở máy khác.
  const isPicking = screen.name === 'pick'
  useEffect(() => {
    if (!isPicking || !user) return
    let isStale = false
    getCurrentGame()
      .then((res) => {
        if (!isStale) setCurrentGame(res.game)
      })
      .catch(() => {}) // không có thẻ "Chơi tiếp" thì vẫn chọn kịch bản được
    return () => {
      isStale = true
    }
  }, [isPicking, user])

  function goToPick() {
    setAlert('')
    setCurrentGame(null)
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

  function handleSessionExpired() {
    setUser(null)
    goToAuth('login', 'Phiên đăng nhập đã hết hạn, đăng nhập lại để chơi tiếp.')
  }

  /** Khách: vào chơi luôn. Đã đăng nhập: server tạo ván và giữ điểm. */
  async function play(scenario: Scenario, replaceCurrent = false) {
    const round = 'round' in screen ? screen.round + 1 : 0
    setAlert('')
    setScenarioToConfirm(null)
    if (!user) return setScreen({ name: 'chat', scenario, round })
    try {
      const { game } = await startGame({ scenarioId: scenario.id, difficulty: scenario.difficulty, replaceCurrent })
      setScreen({ name: 'chat', scenario: { ...scenario, difficulty: game.difficulty }, round, game })
    } catch (err) {
      if (hasStatus(err, 401)) handleSessionExpired()
      else if (hasStatus(err, 409)) setScenarioToConfirm(scenario)
      else setAlert(errorMessage(err))
    }
  }

  async function handleLogout() {
    try {
      await logout()
    } catch (err) {
      return setAlert(errorMessage(err)) // chưa thoát thật thì không được giả vờ là đã thoát
    }
    forgetGuest()
    setUser(null)
    setCurrentGame(null)
    setAlert('')
    setScreen({ name: 'welcome' })
  }

  function renderResumeCard() {
    const scenario = currentGame && findScenario(currentGame.scenarioId)
    if (!currentGame || !scenario) return null
    const resumed = { ...scenario, difficulty: currentGame.difficulty }
    const resume = () => setScreen({ name: 'chat', scenario: resumed, round: 0, game: currentGame })
    return <ResumeCard scenario={scenario} game={currentGame} onResume={resume} />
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
            googleClientId={googleClientId}
            onSignedIn={handleSignedIn}
            onBack={() => setScreen({ name: hasChosenGuest() ? 'pick' : 'welcome' })}
            onPlayAsGuest={playAsGuest}
          />
        )
      case 'pick':
        return (
          <ScenarioPicker
            onSelect={(scenario) => void play(scenario)}
            playerBadge={
              hasAccounts && <PlayerBadge user={user} onLogin={() => goToAuth('login')} onLogout={() => void handleLogout()} />
            }
            resumeCard={renderResumeCard()}
          />
        )
      case 'chat':
        return (
          <ChatScreen
            key={screen.round}
            scenario={screen.scenario}
            game={screen.game}
            onBack={goToPick}
            onFinish={(result) => setScreen({ name: 'result', scenario: screen.scenario, round: screen.round, result })}
          />
        )
      case 'result':
        return (
          <ResultScreen
            scenario={screen.scenario}
            result={screen.result}
            onReplay={() => void play(screen.scenario)}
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
      {scenarioToConfirm && (
        <ConfirmDialog
          title="Bỏ ván đang dở?"
          description="Ván cũ sẽ mất và không tính là thua."
          confirmLabel="Bỏ ván cũ"
          cancelLabel="Giữ ván cũ"
          onConfirm={() => void play(scenarioToConfirm, true)}
          onCancel={() => setScenarioToConfirm(null)}
        />
      )}
    </>
  )
}

export default App
