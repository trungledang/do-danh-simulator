import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { GAME, type BadgeId, type ChatMessage, type Emotion, type GameStatus, type SafetyNotice, type SavedGame, type SavedMessage, type Scenario, type TurnResponse } from '../../shared/contract'
import { emotionFromScore, startScoreFor } from '../../shared/game'
import { postTurn } from '../lib/api'
import { isBlockedEnding } from '../lib/blocked'
import { displayReasons } from '../lib/reasons'
import { hasStatus } from '../lib/apiError'
import { ICON_BUTTON } from '../lib/buttonStyles'
import { playEffect, type Effect } from '../lib/feedback'
import { EMOTIONS } from '../lib/emotion'
import { REAL_PACING, sleep, type Pacing } from '../lib/pacing'
import { isMotionReduced } from '../lib/useSettings'
import BlockedComposer from './BlockedComposer'
import ChatBubble from './ChatBubble'
import HintPanel from './HintPanel'
import ForgivenessBar from './ForgivenessBar'
import SafetyPanel from './SafetyPanel'
import Tutorial, { type TutorialStep } from './Tutorial'
import { fill, uiText } from '../i18n'
import { useUiLang } from '../lib/uiLang'

export interface GameResult {
  status: Exclude<GameStatus, 'playing'>
  score: number
  turnsUsed: number
  lastReply: string
  secretWish?: string
  /** huy hiệu vừa đạt, chỉ có khi đã đăng nhập */
  newBadges?: BadgeId[]
  /** reasons của mọi lượt, để màn kết quả tổng kết */
  reasons: string[]
}

interface Props {
  scenario: Scenario
  /** ván do server giữ điểm (đã đăng nhập), mới hoặc chơi tiếp; không có = khách */
  game?: SavedGame
  onFinish: (result: GameResult) => void
  onBack: () => void
  /** người chơi vừa gửi một tin: từ đây rời màn là mất công */
  onSend?: () => void
  /** có = đang cần hướng dẫn; gọi khi xem hết, bỏ qua, hoặc người chơi tự chơi luôn */
  onTutorialDone?: () => void
  /** nút ⚙️ ở góc phải */
  settingsButton?: ReactNode
  /** nhịp "Đã xem" / "đang gõ…"; test truyền 0ms */
  pacing?: Pacing
}

type Phase = 'idle' | 'seen' | 'typing'

// v3.0 W1: nhân vật nhắn 1–4 tin. Server cũ (chưa có bubbles) thì cả reply là một tin.
function bubbleTexts(res: TurnResponse): string[] {
  const texts = (res.bubbles ?? []).map((b) => b.text || b.reaction || '').filter((t) => t !== '')
  return texts.length > 0 ? texts : [res.reply]
}

function effectOf({ status, delta }: TurnResponse): Effect {
  if (status !== 'playing') return status
  return delta >= 0 ? 'gain' : 'loss'
}

export default function ChatScreen({ scenario, game, onFinish, onBack, onSend, onTutorialDone, settingsButton, pacing = REAL_PACING }: Props) {
  // Nhãn lý do theo ngôn ngữ giao diện trong cài đặt (W4), chatLang theo kịch bản.
  const uiLang = useUiLang()
  const langs = { uiLang, chatLang: scenario.chatLang ?? 'vi' } as const
  const t = uiText(uiLang)
  const [lines, setLines] = useState<SavedMessage[]>(() =>
    game?.history.map((m) => (m.role === 'partner' ? { ...m, reasons: displayReasons(m, langs) } : m)) ?? [
      { role: 'partner', text: scenario.opening },
    ],
  )
  const startScore = game?.score ?? startScoreFor(scenario.difficulty) // dễ 40 · vừa 30 · khó 25
  const [score, setScore] = useState<number>(startScore)
  const [turnsUsed, setTurnsUsed] = useState(game?.turnsUsed ?? 0)
  // Lượt đầu chưa có response: dùng đúng hàm của backend (shared/game.ts). Sau đó LẤY TỪ RESPONSE.
  const [emotion, setEmotion] = useState<Emotion>(emotionFromScore(startScore))
  const [lastDelta, setLastDelta] = useState<number | undefined>()
  const [input, setInput] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [safety, setSafety] = useState<SafetyNotice | null>(null)
  /** W4: bị block thì khoá khung nhập một nhịp rồi mới sang màn kết quả */
  const [isBlocked, setIsBlocked] = useState(false)
  const blockedResult = useRef<GameResult | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const [tutorialStep, setTutorialStep] = useState<TutorialStep>('score')
  const shownStep = onTutorialDone && tutorialStep
  const pending = phase !== 'idle'
  const isPaused = safety !== null // đang hiện bảng hỗ trợ: tạm dừng nhập vai

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: isMotionReduced() ? 'auto' : 'smooth', block: 'end' })
  }, [lines.length, phase])

  const message = input.trim()
  const canSend = !pending && !isPaused && message.length > 0 && message.length <= GAME.MAX_MESSAGE_LENGTH

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSend) return
    const history: ChatMessage[] = lines.map(({ role, text }) => ({ role, text }))
    setError(null)
    setLines((prev) => [...prev, { role: 'user', text: message }]) // hiện ngay, bỏ nếu lỗi
    setInput('') // xoá NGAY: người chơi có thể gõ câu tiếp trong lúc nhân vật "đang gõ…" (e2e B4)
    setPhase('seen')
    onSend?.()
    onTutorialDone?.()
    playEffect('send')
    const request = postTurn(
      game
        ? { gameId: game.gameId, message }
        : { scenarioId: scenario.id, history, message, score, difficulty: scenario.difficulty, ...(scenario.chatLang && { chatLang: scenario.chatLang }) },
    )
    request.catch(() => {}) // tránh unhandled rejection khi đang chờ "Đã xem"

    await sleep(pacing.seenMs)
    if (!alive.current) return
    setPhase('typing')
    const typingStart = Date.now()

    let res: TurnResponse
    try {
      res = await request
    } catch (err) {
      if (!alive.current) return
      setLines((prev) => prev.slice(0, -1)) // không trừ lượt, trả tin về ô nhập
      setInput((cur) => cur || message)
      // Nhắn quá nhanh, phiên hết hạn, ván không còn: câu của server nói rõ phải làm gì
      setError(hasStatus(err, 401, 404, 409, 429) ? err.message : uiText(uiLang).common.aiBusy)
      setPhase('idle')
      return
    }
    if (res.safety) {
      // Lượt không được tính và không vào lịch sử: bỏ tin vừa gửi khỏi cuộc chat, hiện bảng hỗ trợ.
      setLines((prev) => prev.slice(0, -1))
      setSafety(res.safety)
      setPhase('idle')
      return
    }

    const texts = bubbleTexts(res)
    await sleep(pacing.typingMs(texts[0]) - (Date.now() - typingStart))
    if (!alive.current) return

    const used = turnsUsed + 1
    const reasons = displayReasons(res, langs)
    // Tin đầu hiện cùng điểm mới; các tin sau mỗi tin một nhịp "đang gõ…". Lý do hiện khi đã nhắn xong.
    // Cả lượt vẫn là MỘT tin trong lịch sử (các bong bóng nối bằng xuống dòng) để gửi lại cho server.
    setLines((prev) => [...prev, { role: 'partner', text: texts[0] }])
    setScore(res.score)
    setEmotion(res.emotion)
    setLastDelta(res.delta)
    setTurnsUsed(used)
    for (let i = 1; i < texts.length; i++) {
      await sleep(pacing.typingMs(texts[i]))
      if (!alive.current) return
      const text = texts.slice(0, i + 1).join('\n')
      setLines((prev) => [...prev.slice(0, -1), { role: 'partner', text }])
    }
    setLines((prev) => [...prev.slice(0, -1), { role: 'partner', text: texts.join('\n'), reasons }])
    setPhase('idle')
    playEffect(effectOf(res))
    if (res.status !== 'playing') {
      const result: GameResult = {
        status: res.status,
        score: res.score,
        turnsUsed: used,
        lastReply: res.reply,
        secretWish: res.secretWish,
        newBadges: res.newBadges,
        reasons: [...lines.flatMap((l) => l.reasons ?? []), ...(reasons ?? [])],
      }
      if (!isBlockedEnding(res, 'game')) return onFinish(result)
      // Như app nhắn tin thật: khung nhập khoá xám, đọc được tin cuối của nhân vật rồi mới sang màn kết quả.
      blockedResult.current = result
      setIsBlocked(true)
      await sleep(pacing.blockedMs ?? 0)
      if (alive.current) showBlockedResult()
    }
  }

  /** Sang màn kết quả đúng một lần: hết nhịp dừng, hoặc người chơi bấm "Xem kết quả" trước. */
  function showBlockedResult() {
    const result = blockedResult.current
    blockedResult.current = null
    if (result) onFinish(result)
  }

  const mood = EMOTIONS[emotion]

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col bg-surface">
      <header className="sticky top-0 z-10 flex flex-col gap-3 bg-surface px-4 pt-3 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={t.game.chat.back}
            className={ICON_BUTTON}
          >
            ←
          </button>
          <span
            aria-hidden="true"
            className={`grid size-12 shrink-0 place-items-center rounded-chip text-2xl ${mood.soft}`}
          >
            {scenario.emoji}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 lang={langs.chatLang} className="text-xl font-bold break-words text-ink">
              {scenario.partnerName}
            </h1>
            <span
              className={`self-start rounded-chip px-2.5 py-0.5 text-sm font-semibold ${mood.soft} ${mood.text}`}
            >
              {mood.emoji} {t.common.emotions[emotion]}
            </span>
          </div>
          {settingsButton}
        </div>
        <ForgivenessBar turnsUsed={turnsUsed} score={score} emotion={emotion} delta={lastDelta} deltaKey={turnsUsed} isHighlighted={shownStep === 'score'} />
      </header>

      <ol aria-label={t.common.conversation} className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {scenario.situation && (
          <li lang={langs.chatLang} className="mx-auto max-w-[90%] rounded-card bg-surface-high px-4 py-2 text-center text-sm text-ink-muted">
            {scenario.situation}
          </li>
        )}
        {lines.map((l, i) => (
          <ChatBubble
            key={i}
            role={l.role}
            text={l.text}
            reasons={l.reasons}
            seen={pending && l.role === 'user' && i === lines.length - 1}
          />
        ))}
        {phase === 'typing' && <ChatBubble role="partner" typing partnerName={scenario.partnerName} />}
        <div ref={endRef} />
      </ol>

      {safety && (
        <SafetyPanel
          notice={safety}
          onContinue={() => {
            setSafety(null)
            inputRef.current?.focus()
          }}
        />
      )}

      {error && (
        <p
          role="alert"
          className="mx-4 mb-2 rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious"
        >
          😵 {error}
        </p>
      )}

      {isBlocked ? (
        <BlockedComposer onSeeResult={showBlockedResult} />
      ) : (
        <form onSubmit={handleSubmit} className="relative flex items-end gap-2 bg-surface px-4 pt-2 pb-4">
          {shownStep && onTutorialDone && <Tutorial step={shownStep} onStep={setTutorialStep} onDone={onTutorialDone} />}
          <HintPanel
            scenarioId={scenario.id}
            gameId={game?.gameId}
            history={lines.map(({ role, text }) => ({ role, text }))}
            score={score}
            disabled={pending || isPaused}
            isHighlighted={shownStep === 'hint'}
            onAsk={onTutorialDone}
            onUse={(suggestion) => {
              setInput(suggestion.slice(0, GAME.MAX_MESSAGE_LENGTH))
              inputRef.current?.focus()
            }}
          />
          <div className="flex min-w-0 flex-1 flex-col rounded-input bg-card px-4 py-2 shadow-card focus-within:outline-2 focus-within:outline-primary">
            <label htmlFor="chat-input" className="sr-only">
              {t.common.yourMessage}
            </label>
            <input
              id="chat-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={GAME.MAX_MESSAGE_LENGTH}
              placeholder={fill(t.common.messagePlaceholder, { name: scenario.partnerName })}
              autoComplete="off"
              disabled={isPaused}
              className="min-h-8 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted"
            />
            <span className="self-end text-sm text-ink-muted" aria-hidden="true">
              {input.length}/{GAME.MAX_MESSAGE_LENGTH}
            </span>
          </div>
          <button
            type="submit"
            disabled={!canSend}
            className="min-h-11 shrink-0 rounded-input bg-primary px-5 font-bold text-on-primary shadow-press transition-colors enabled:hover:bg-primary-hover active:translate-y-1 active:shadow-none disabled:bg-surface-high disabled:text-ink-muted disabled:shadow-none"
          >
            {t.common.send}
          </button>
        </form>
      )}
    </div>
  )
}
