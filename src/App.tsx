import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ChatLang, ChatMessage, Me, PlaybookCard, RehearsalChannel, RehearsalState, SavedGame, Scenario } from '../shared/contract'
import { findScenario } from '../shared/scenarios'
import AuthScreen from './components/auth/AuthScreen'
import WelcomeScreen from './components/auth/WelcomeScreen'
import ChatScreen, { type GameResult } from './components/ChatScreen'
import ConfirmDialog from './components/ConfirmDialog'
import DemoNotice from './components/DemoNotice'
import PeopleScreen from './components/dossier/PeopleScreen'
import NotebookScreen from './components/lab/NotebookScreen'
import PlaybookSheet from './components/lab/PlaybookSheet'
import PlayerBadge from './components/PlayerBadge'
import ImportScreen from './components/practice/ImportScreen'
import LocalHistorySheet from './components/practice/LocalHistorySheet'
import PracticeEntry from './components/practice/PracticeEntry'
import PreSendScreen from './components/practice/PreSendScreen'
import QuickCreateScreen from './components/practice/QuickCreateScreen'
import RehearsalScreen, { type RehearsalStart } from './components/rehearsal/RehearsalScreen'
import ProfileScreen from './components/profile/ProfileScreen'
import ResultScreen from './components/ResultScreen'
import ResumeCard from './components/ResumeCard'
import ScenarioPicker from './components/ScenarioPicker'
import SettingsPanel from './components/settings/SettingsPanel'
import { getCurrentGame, getMe, logout, startGame } from './lib/api'
import { errorMessage, hasStatus } from './lib/apiError'
import { ICON_BUTTON } from './lib/buttonStyles'
import { forgetGuest, hasChosenGuest, rememberGuest } from './lib/guestChoice'
import { canGoBack, parsePath, setAddress, type AuthMode, type Route } from './lib/routes'
import { FAST_PACING, REAL_PACING } from './lib/pacing'
import { readLocal, removeLocal, writeLocal } from './lib/localStore'
import { panicClear } from './lib/panicClear'
import { privacyVault } from './lib/privacyVault'
import { uiText } from './i18n'
import { getActiveUiLang, UiLangContext } from './lib/uiLang'
import { useSettings } from './lib/useSettings'
import { getRehearsalTree, startRehearsal } from './lib/rehearsalApi'
import { turnsFromTree } from './lib/rehearsalTree'

const TUTORIAL_SEEN_KEY = 'do-danh:tutorial-seen'
/** F79: đã đọc lời báo của bản dùng thử công khai. Tiền tố do-danh: nên Xoá sạch cũng xoá, lần sau hiện lại. */
const DEMO_NOTICE_SEEN_KEY = 'do-danh:demo-notice-seen'
const NOTICE_MS = 5000

// Màn đang mở nằm trong useState; địa chỉ trang chạy theo nó (src/lib/routes.ts), không dùng thư viện router.
type Screen =
  | { name: 'loading' | 'welcome' | 'pick' | 'profile' }
  | { name: 'auth'; mode: AuthMode; isVerifying?: boolean; notice?: string }
  | { name: 'chat'; scenario: Scenario; round: number; game?: SavedGame }
  | { name: 'result'; scenario: Scenario; result: GameResult }
  // v3.0 W2: phòng tập với người thật
  | { name: 'quick' | 'import' | 'people' }
  | { name: 'rehearsal'; start: RehearsalStart; context?: ChatMessage[]; round: number; tip?: PlaybookCard }
  // v3.0 W3: kiểm tra tin trước khi gửi
  | { name: 'presend' }
  // v3.0 W4: sổ tay; mở từ hồ sơ thì lọc sẵn theo người đó (bộ lọc không nằm trong địa chỉ)
  | { name: 'notebook'; dossierId?: string }

function toRoute(screen: Screen): Route | null {
  switch (screen.name) {
    case 'loading':
      return null
    case 'auth':
      return screen.isVerifying ? { name: 'verify' } : { name: 'auth', mode: screen.mode }
    case 'chat':
      return { name: 'chat', scenarioId: screen.scenario.id }
    case 'rehearsal':
      return { name: 'rehearsal', sessionId: screen.start.state.sessionId }
    case 'notebook':
      return { name: 'notebook' }
    default:
      return { name: screen.name }
  }
}

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'loading' })
  const [user, setUser] = useState<Me | null>(null)
  const [hasAccounts, setHasAccounts] = useState(false)
  const [googleClientId, setGoogleClientId] = useState<string>()
  const [isDemoNoticeOpen, setIsDemoNoticeOpen] = useState(false)
  const [currentGame, setCurrentGame] = useState<SavedGame | null>(null)
  const [scenarioToConfirm, setScenarioToConfirm] = useState<Scenario | null>(null)
  const [alert, setAlert] = useState('')
  const { settings, changeSettings, resetLocalSettings, hasSaveError } = useSettings(user)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isPlaybookOpen, setIsPlaybookOpen] = useState(false) // v3.0 W4: thẻ chiêu mở từ màn chọn kịch bản
  /** W5 (F40): ngôn ngữ cuộc nhắn chọn ở màn kịch bản, giữ trong phiên này; null = theo ngôn ngữ giao diện */
  const [pickerChatLang, setPickerChatLang] = useState<ChatLang | null>(null)
  const [needsTutorial, setNeedsTutorial] = useState(() => readLocal(TUTORIAL_SEEN_KEY) === null)
  /** W4 (F65): số phiên tập lưu trên máy (kho riêng tư) và tấm đọc lại */
  const [localHistoryCount, setLocalHistoryCount] = useState(0)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  /** W4 (F65): hộp xác nhận Panic Clear, và dòng báo đã xoá */
  const [isConfirmingPanic, setIsConfirmingPanic] = useState(false)
  const [notice, setNotice] = useState('')

  const [isLeavingGame, setIsLeavingGame] = useState(false)
  const hasUnsavedGame = useRef(false) // khách đã nhắn ít nhất một tin
  const lastResult = useRef<Screen | null>(null) // để Back/Forward mở lại được màn kết quả
  const addressVersion = useRef(0)
  const round = useRef(0)
  const nextRound = () => ++round.current // mỗi ván một số, để ChatScreen bắt đầu lại từ đầu

  function open(next: Screen, isReplacing = false) {
    addressVersion.current++
    setAlert('')
    setNotice('')
    setScenarioToConfirm(null)
    setIsSettingsOpen(false)
    setIsHistoryOpen(false)
    setIsPlaybookOpen(false)
    setScreen(next)
    const route = toRoute(next)
    if (route) setAddress(route, isReplacing)
  }

  /** Nút ← trong game đi cùng đường với Back của trình duyệt. Không có màn trước thì mở `fallback`. */
  function goBack(fallback: Screen) {
    if (canGoBack()) history.back()
    else open(fallback, true)
  }

  /** Mở màn theo địa chỉ hiện tại. Màn không mở được (hết phiên, mất ván) thì về màn đầu. */
  async function openFromAddress(me: Me | null, canSignIn: boolean) {
    const version = ++addressVersion.current
    const route = parsePath(location.pathname)
    const isSignedOut = canSignIn && !me
    const home: Screen = { name: isSignedOut && !hasChosenGuest() ? 'welcome' : 'pick' }

    if (route.name === 'welcome' && isSignedOut) return open({ name: 'welcome' }, true)
    if (route.name === 'auth' && isSignedOut) return open({ name: 'auth', mode: route.mode }, true)
    if (route.name === 'verify' && isSignedOut && screen.name === 'auth') return open({ ...screen, isVerifying: true }, true)
    if (route.name === 'profile' && me) return open({ name: 'profile' }, true)
    if (route.name === 'result' && lastResult.current) return open(lastResult.current, true)
    if (route.name === 'quick' || route.name === 'import' || route.name === 'presend') return open({ name: route.name }, true)
    if (route.name === 'people' && me) return open({ name: 'people' }, true)
    if (route.name === 'notebook' && (me || canSignIn)) return open({ name: 'notebook' }, true) // khách thấy lời mời đăng nhập
    if (route.name === 'rehearsal' && route.sessionId && me) {
      // Phiên có lưu: tải lại nhánh đang chọn từ server. Phiên không lưu (token) không mở lại được sau khi tải trang.
      setScreen({ name: 'loading' })
      const tree = await getRehearsalTree(route.sessionId).catch(() => null)
      if (version !== addressVersion.current) return
      if (tree) {
        const { opening, turns } = turnsFromTree(tree)
        return open({ name: 'rehearsal', start: { state: tree.state, opening, turns }, round: nextRound() }, true)
      }
    }
    if (route.name === 'chat' && me) {
      setScreen({ name: 'loading' })
      const game = await getCurrentGame().then((res) => res.game, () => null)
      if (version !== addressVersion.current) return // đã sang màn khác trong lúc chờ
      const scenario = game && findScenario(game.scenarioId)
      if (scenario && scenario.id === route.scenarioId)
        return open({ name: 'chat', scenario: { ...scenario, difficulty: game.difficulty }, round: nextRound(), game }, true)
    }
    open(home, true)
  }

  const start = useEffectEvent((me: Me | null, canSignIn: boolean) => void openFromAddress(me, canSignIn))
  useEffect(() => {
    getMe()
      .then((me) => {
        setUser(me.user)
        setHasAccounts(me.accountsEnabled)
        setGoogleClientId(me.googleClientId)
        if (me.publicDemo && readLocal(DEMO_NOTICE_SEEN_KEY) === null) setIsDemoNoticeOpen(true)
        start(me.user, me.accountsEnabled)
      })
      .catch(() => start(null, false)) // phần tài khoản hỏng thì vẫn chơi được như khách
  }, [])

  const handlePopState = useEffectEvent(() => {
    if (addressVersion.current === 0) return // /api/me chưa trả lời, lát nữa đọc địa chỉ sau
    const route = toRoute(screen)
    if ((screen.name === 'chat' || screen.name === 'rehearsal') && hasUnsavedGame.current && route) {
      setAddress(route) // Back đã đổi địa chỉ, trả lại rồi mới hỏi
      setIsSettingsOpen(false)
      setIsLeavingGame(true)
      return
    }
    void openFromAddress(user, hasAccounts)
  })
  useEffect(() => {
    const listener = () => handlePopState()
    window.addEventListener('popstate', listener)
    return () => window.removeEventListener('popstate', listener)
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

  // W4 (F65): kho riêng tư tự xoá phiên quá hạn khi mở app và khi đổi hạn giữ trong cài đặt.
  const ttlHours = settings.localTtlHours
  useEffect(() => {
    privacyVault.purge().catch(() => {}) // trình duyệt chặn IndexedDB: không có gì để xoá
  }, [ttlHours])

  // Màn chọn hiện hàng "Lịch sử luyện tập trên máy này" khi kho còn phiên.
  useEffect(() => {
    if (!isPicking) return
    let isStale = false
    privacyVault.list().then(
      (entries) => !isStale && setLocalHistoryCount(entries.length),
      () => {},
    )
    return () => {
      isStale = true
    }
  }, [isPicking, ttlHours])

  // Dòng "đã xoá sạch" tự ẩn sau vài giây.
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  /**
   * W4 (F65) Panic Clear: về màn đầu trước (gỡ màn tập và mọi trạng thái tập trong bộ nhớ), rồi xoá kho IndexedDB
   * và các khoá `do-danh:` trên máy. Phiên đăng nhập là cookie httpOnly của server, không phải dữ liệu tập trên
   * máy, nên giữ nguyên (muốn rời hẳn thì đăng xuất, hộp xác nhận nói rõ điều này).
   */
  async function handlePanicClear() {
    const privacy = uiText(settings.uiLang).privacy
    setIsConfirmingPanic(false)
    setIsLeavingGame(false)
    hasUnsavedGame.current = false
    lastResult.current = null
    setPickerChatLang(null)
    // Khách: lựa chọn "chơi khách" cũng bị xoá nên về màn chào (nếu có tài khoản), như lần đầu mở app.
    open({ name: !user && hasAccounts ? 'welcome' : 'pick' }, true)
    resetLocalSettings()
    setNeedsTutorial(true)
    setLocalHistoryCount(0)
    try {
      await panicClear()
      setNotice(privacy.panicDone)
    } catch {
      setAlert(privacy.panicFailed)
    }
  }

  /** Vào phòng tập. Từ tạo nhanh, nhập ảnh thì thay màn đó (Back về màn chọn); từ người quen thì Back về danh sách. */
  function openRehearsal(state: RehearsalState, context?: ChatMessage[], tip?: PlaybookCard) {
    hasUnsavedGame.current = false
    const isReplacing = screen.name === 'quick' || screen.name === 'import'
    open({ name: 'rehearsal', start: { state, opening: state.opening ?? '' }, context, round: nextRound(), tip }, isReplacing)
  }

  /**
   * v3.0 W4: "Thử áp dụng" một thẻ chiêu: cùng đường với kịch bản có sẵn ở phòng tập (startRehearsal theo scenarioId),
   * mục tiêu của thẻ, ngôn ngữ cuộc nhắn theo ngôn ngữ giao diện (bản EN của thẻ đi với kịch bản EN). Lỗi ném lại cho Sheet báo.
   */
  async function tryPlaybookCard(card: PlaybookCard) {
    const state = await startRehearsal({ scenarioId: card.scenarioId, goalType: card.goalType, mode: 'ranked', channel: 'chat', chatLang: settings.uiLang })
    openRehearsal(state, undefined, card)
  }

  const handleRehearsalUnsaved = useCallback((hasUnsaved: boolean) => {
    hasUnsavedGame.current = hasUnsaved
  }, [])

  function playAsGuest() {
    rememberGuest()
    open({ name: 'pick' })
  }

  const goToAuth = (mode: AuthMode, notice?: string) => open({ name: 'auth', mode, notice })

  function handleSignedIn(me: Me) {
    setUser(me)
    setCurrentGame(null)
    open({ name: 'pick' }, true)
  }

  const handleSessionExpired = useCallback(() => {
    setUser(null)
    open({ name: 'auth', mode: 'login', notice: uiText(getActiveUiLang()).common.sessionExpired })
  }, [])

  function finishTutorial() {
    writeLocal(TUTORIAL_SEEN_KEY, '1')
    setNeedsTutorial(false)
  }

  function replayTutorial() {
    removeLocal(TUTORIAL_SEEN_KEY)
    setNeedsTutorial(true)
  }

  function leaveGame() {
    hasUnsavedGame.current = false
    setIsLeavingGame(false)
    setCurrentGame(null)
    goBack({ name: 'pick' })
  }

  /** Khách: vào chơi luôn. Đã đăng nhập: server tạo ván và giữ điểm. */
  async function play(scenario: Scenario, replaceCurrent = false) {
    const isReplay = screen.name === 'result' // Back từ ván mới phải về màn chọn, không về kết quả cũ
    setAlert('')
    setScenarioToConfirm(null)
    hasUnsavedGame.current = false
    if (!user) return open({ name: 'chat', scenario, round: nextRound() }, isReplay)
    try {
      const { game } = await startGame({ scenarioId: scenario.id, difficulty: scenario.difficulty, replaceCurrent })
      open({ name: 'chat', scenario: { ...scenario, difficulty: game.difficulty }, round: nextRound(), game }, isReplay)
    } catch (err) {
      if (hasStatus(err, 401)) handleSessionExpired()
      else if (hasStatus(err, 409)) setScenarioToConfirm(scenario)
      else setAlert(errorMessage(err))
    }
  }

  /**
   * Kịch bản có sẵn mở trong phòng tập (khách cũng được), không phải ván chat 10 lượt: kênh email (v3.0 W3), và
   * kịch bản tiếng Anh ở cả hai kênh (W5, F40: ván do server giữ chỉ có tiếng Việt). `chatLang` chỉ gửi khi kịch bản có.
   */
  const isStartingRehearsal = useRef(false)
  async function playRehearsal(scenario: Scenario, channel: RehearsalChannel) {
    if (isStartingRehearsal.current) return
    isStartingRehearsal.current = true
    setAlert('')
    try {
      const state = await startRehearsal({
        scenarioId: scenario.id,
        difficulty: scenario.difficulty,
        mode: settings.defaultMode,
        channel,
        ...(scenario.chatLang && { chatLang: scenario.chatLang }),
      })
      openRehearsal(state)
    } catch (err) {
      if (hasStatus(err, 401)) handleSessionExpired()
      else setAlert(errorMessage(err))
    } finally {
      isStartingRehearsal.current = false
    }
  }

  async function handleLogout() {
    try {
      await logout()
    } catch (err) {
      return setAlert(errorMessage(err)) // chưa thoát thật thì không được giả vờ là đã thoát
    }
    handleSignedOut()
  }

  function handleSignedOut() {
    forgetGuest()
    setUser(null)
    setCurrentGame(null)
    lastResult.current = null
    open({ name: 'welcome' }, true)
  }

  function renderResumeCard() {
    const scenario = currentGame && findScenario(currentGame.scenarioId)
    if (!currentGame || !scenario) return null
    const resumed = { ...scenario, difficulty: currentGame.difficulty }
    const resume = () => open({ name: 'chat', scenario: resumed, round: nextRound(), game: currentGame })
    return <ResumeCard scenario={scenario} game={currentGame} onResume={resume} />
  }

  const t = uiText(settings.uiLang)
  const settingsButton = (
    <button type="button" onClick={() => setIsSettingsOpen(true)} aria-label={t.common.settings} className={ICON_BUTTON}>
      ⚙️
    </button>
  )

  function renderScreen() {
    switch (screen.name) {
      case 'loading':
        return (
          <div role="status" aria-label={t.game.app.loading} className="mx-auto flex w-full max-w-[480px] flex-col gap-4 px-4 py-6">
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
            mode={screen.mode}
            // Đăng nhập <-> tạo tài khoản là hai mặt của một form: Back đi thẳng ra ngoài
            onModeChange={(mode) => open({ name: 'auth', mode }, mode !== 'forgot')}
            isVerifying={screen.isVerifying ?? false}
            onVerifyStart={() => open({ ...screen, isVerifying: true })}
            notice={screen.notice}
            googleClientId={googleClientId}
            onSignedIn={handleSignedIn}
            onBack={() =>
              goBack(screen.mode === 'forgot' ? { name: 'auth', mode: 'login' } : { name: hasChosenGuest() ? 'pick' : 'welcome' })
            }
            onPlayAsGuest={playAsGuest}
          />
        )
      case 'pick':
        return (
          <ScenarioPicker
            onSelect={(scenario) => void play(scenario)}
            onSelectRehearsal={(scenario, channel) => void playRehearsal(scenario, channel)}
            chatLang={pickerChatLang ?? settings.uiLang}
            onChatLangChange={setPickerChatLang}
            playerBadge={
              hasAccounts && <PlayerBadge user={user} onLogin={() => goToAuth('login')} onOpenProfile={() => open({ name: 'profile' })} />
            }
            settingsButton={settingsButton}
            defaultLevel={settings.difficulty}
            resumeCard={renderResumeCard()}
            practiceSection={
              <PracticeEntry
                isLoggedIn={user !== null}
                onQuickCreate={() => open({ name: 'quick' })}
                onImport={() => open({ name: 'import' })}
                onPeople={() => open({ name: 'people' })}
                onPresend={() => open({ name: 'presend' })}
                localHistory={{ count: localHistoryCount, ttlHours, onOpen: () => setIsHistoryOpen(true) }}
                onPlaybook={() => setIsPlaybookOpen(true)}
                onNotebook={hasAccounts ? () => open({ name: 'notebook' }) : undefined} // server tắt tài khoản thì không có sổ tay
                uiLang={settings.uiLang}
              />
            }
          />
        )
      case 'profile':
        return (
          user && (
            <ProfileScreen
              user={user}
              onUserChange={setUser}
              onBack={() => goBack({ name: 'pick' })}
              onPlay={() => goBack({ name: 'pick' })}
              onSessionExpired={handleSessionExpired}
              onLogout={() => void handleLogout()}
              onDeleted={handleSignedOut}
              googleClientId={googleClientId}
            />
          )
        )
      case 'chat':
        return (
          <ChatScreen
            key={screen.round}
            scenario={screen.scenario}
            game={screen.game}
            settingsButton={settingsButton}
            pacing={settings.replyPace === 'fast' ? FAST_PACING : REAL_PACING}
            onTutorialDone={needsTutorial ? finishTutorial : undefined}
            onSend={() => {
              hasUnsavedGame.current = !user
            }}
            onBack={() => (hasUnsavedGame.current ? setIsLeavingGame(true) : leaveGame())}
            onFinish={(result) => {
              hasUnsavedGame.current = false
              setIsLeavingGame(false)
              const next: Screen = { name: 'result', scenario: screen.scenario, result }
              lastResult.current = next
              open(next, true)
            }}
          />
        )
      case 'quick':
        return (
          <QuickCreateScreen
            isLoggedIn={user !== null}
            onBack={() => goBack({ name: 'pick' })}
            onStarted={(state) => openRehearsal(state)}
            onSessionExpired={handleSessionExpired}
            defaultMode={settings.defaultMode}
            settingsButton={settingsButton}
          />
        )
      case 'import':
        return (
          <ImportScreen
            isLoggedIn={user !== null}
            onBack={() => goBack({ name: 'pick' })}
            onStarted={openRehearsal}
            onSessionExpired={handleSessionExpired}
            defaultMode={settings.defaultMode}
            settingsButton={settingsButton}
          />
        )
      case 'presend':
        return <PreSendScreen onBack={() => goBack({ name: 'pick' })} settingsButton={settingsButton} />
      case 'notebook':
        return (
          <NotebookScreen
            key={screen.dossierId ?? ''}
            isLoggedIn={user !== null}
            uiLang={settings.uiLang}
            dossierId={screen.dossierId}
            onBack={() => goBack({ name: 'pick' })}
            onSignIn={() => goToAuth('login')}
            onSessionExpired={handleSessionExpired}
          />
        )
      case 'people':
        return (
          user && (
            <PeopleScreen
              onBack={() => goBack({ name: 'pick' })}
              onStarted={(state) => openRehearsal(state)}
              onSessionExpired={handleSessionExpired}
              defaultMode={settings.defaultMode}
              settingsButton={settingsButton}
              onOpenNotes={(dossier) => open({ name: 'notebook', dossierId: dossier.id })}
            />
          )
        )
      case 'rehearsal':
        return (
          <RehearsalScreen
            key={screen.round}
            start={screen.start}
            context={screen.context}
            settingsButton={settingsButton}
            pacing={settings.replyPace === 'fast' ? FAST_PACING : REAL_PACING}
            onUnsavedChange={handleRehearsalUnsaved}
            onBack={() => (hasUnsavedGame.current ? setIsLeavingGame(true) : leaveGame())}
            isLoggedIn={user !== null}
            uiLang={settings.uiLang}
            tip={screen.tip}
            onTryCard={tryPlaybookCard}
          />
        )
      case 'result':
        return (
          <ResultScreen
            scenario={screen.scenario}
            result={screen.result}
            onReplay={() => void play(screen.scenario)}
            onPick={leaveGame}
            onRegister={hasAccounts && !user ? () => goToAuth('register') : undefined}
          />
        )
    }
  }

  // W4: ngôn ngữ giao diện trong cài đặt tới mọi component qua useUiLang()
  return (
    <UiLangContext value={settings.uiLang}>
      {renderScreen()}
      {alert && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-4 z-30 mx-auto max-w-[448px] rounded-card bg-emotion-furious-soft px-4 py-3 text-center text-sm font-semibold text-emotion-furious shadow-card"
        >
          ⚠️ {alert}
        </p>
      )}
      {isSettingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={changeSettings}
          onClose={() => setIsSettingsOpen(false)}
          isGuest={!user}
          isInGame={screen.name === 'chat'}
          onReplayTutorial={replayTutorial}
          hasSaveError={hasSaveError}
          onPanicClear={() => setIsConfirmingPanic(true)}
        />
      )}
      {isDemoNoticeOpen && (
        <DemoNotice
          onAccept={() => {
            writeLocal(DEMO_NOTICE_SEEN_KEY, '1')
            setIsDemoNoticeOpen(false)
          }}
          onClose={() => setIsDemoNoticeOpen(false)}
        />
      )}
      {isConfirmingPanic && (
        <ConfirmDialog
          title={t.privacy.panicTitle}
          description={t.privacy.panicDescription}
          confirmLabel={t.privacy.panicConfirm}
          cancelLabel={t.privacy.panicCancel}
          onConfirm={() => void handlePanicClear()}
          onCancel={() => setIsConfirmingPanic(false)}
        />
      )}
      {notice && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-4 z-30 mx-auto max-w-[448px] rounded-card bg-surface-high px-4 py-3 text-center text-sm font-semibold text-ink shadow-card"
        >
          🧹 {notice}
        </p>
      )}
      {isHistoryOpen && <LocalHistorySheet ttlHours={ttlHours} onClose={() => setIsHistoryOpen(false)} />}
      {isPlaybookOpen && screen.name === 'pick' && (
        <PlaybookSheet uiLang={settings.uiLang} isLoggedIn={user !== null} onTry={tryPlaybookCard} onClose={() => setIsPlaybookOpen(false)} />
      )}
      {isLeavingGame && (
        screen.name === 'rehearsal' ? (
          <ConfirmDialog
            title={t.game.app.leaveRehearsalTitle}
            description={t.game.app.leaveRehearsalDescription}
            confirmLabel={t.game.app.leaveRehearsalConfirm}
            cancelLabel={t.game.app.leaveRehearsalCancel}
            onConfirm={leaveGame}
            onCancel={() => setIsLeavingGame(false)}
          />
        ) : (
          <ConfirmDialog
            title={t.game.app.leaveGameTitle}
            description={t.game.app.leaveGameDescription}
            confirmLabel={t.game.app.leaveGameConfirm}
            cancelLabel={t.game.app.leaveGameCancel}
            onConfirm={leaveGame}
            onCancel={() => setIsLeavingGame(false)}
          />
        )
      )}
      {scenarioToConfirm && (
        <ConfirmDialog
          title={t.game.app.replaceGameTitle}
          description={t.game.app.replaceGameDescription}
          confirmLabel={t.game.app.replaceGameConfirm}
          cancelLabel={t.game.app.replaceGameCancel}
          onConfirm={() => void play(scenarioToConfirm, true)}
          onCancel={() => setScenarioToConfirm(null)}
        />
      )}
    </UiLangContext>
  )
}

export default App
