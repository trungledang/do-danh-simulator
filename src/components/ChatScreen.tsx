import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { GAME, type BadgeId, type ChatMessage, type Emotion, type GameStatus, type SavedGame, type SavedMessage, type Scenario, type TurnResponse } from '../../shared/contract'
import { emotionFromScore, startScoreFor } from '../../shared/game'
import { postTurn } from '../lib/api'
import { displayReasons } from '../lib/reasons'
import { hasStatus } from '../lib/apiError'
import { ICON_BUTTON } from '../lib/buttonStyles'
import { playEffect, type Effect } from '../lib/feedback'
import { EMOTIONS } from '../lib/emotion'
import { REAL_PACING, sleep, type Pacing } from '../lib/pacing'
import { isMotionReduced } from '../lib/useSettings'
import ChatBubble from './ChatBubble'
import HintPanel from './HintPanel'
import ForgivenessBar from './ForgivenessBar'
import Tutorial, { type TutorialStep } from './Tutorial'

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

const ERROR_TOAST = 'Nhân vật đang bận suy nghĩ, thử lại nhé'

function effectOf({ status, delta }: TurnResponse): Effect {
  if (status !== 'playing') return status
  return delta >= 0 ? 'gain' : 'loss'
}

export default function ChatScreen({ scenario, game, onFinish, onBack, onSend, onTutorialDone, settingsButton, pacing = REAL_PACING }: Props) {
  // Giao diện v3.0 W0 vẫn tiếng Việt; chọn uiLang ở W4. chatLang theo kịch bản.
  const langs = { uiLang: 'vi', chatLang: scenario.chatLang ?? 'vi' } as const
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

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: isMotionReduced() ? 'auto' : 'smooth', block: 'end' })
  }, [lines.length, phase])

  const message = input.trim()
  const canSend = !pending && message.length > 0 && message.length <= GAME.MAX_MESSAGE_LENGTH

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
      setError(hasStatus(err, 401, 404, 409, 429) ? err.message : ERROR_TOAST)
      setPhase('idle')
      return
    }
    await sleep(pacing.typingMs(res.reply) - (Date.now() - typingStart))
    if (!alive.current) return

    const used = turnsUsed + 1
    const reasons = displayReasons(res, langs)
    setLines((prev) => [...prev, { role: 'partner', text: res.reply, reasons }])
    setScore(res.score)
    setEmotion(res.emotion)
    setLastDelta(res.delta)
    setTurnsUsed(used)
    setPhase('idle')
    playEffect(effectOf(res))
    if (res.status !== 'playing') {
      onFinish({
        status: res.status,
        score: res.score,
        turnsUsed: used,
        lastReply: res.reply,
        secretWish: res.secretWish,
        newBadges: res.newBadges,
        reasons: [...lines.flatMap((l) => l.reasons ?? []), ...(reasons ?? [])],
      })
    }
  }

  const mood = EMOTIONS[emotion]

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col bg-surface">
      <header className="sticky top-0 z-10 flex flex-col gap-3 bg-surface px-4 pt-3 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại chọn kịch bản"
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
            <h1 className="text-xl font-bold text-ink">{scenario.partnerName}</h1>
            <span
              className={`self-start rounded-chip px-2.5 py-0.5 text-sm font-semibold ${mood.soft} ${mood.text}`}
            >
              {mood.emoji} {mood.label}
            </span>
          </div>
          {settingsButton}
        </div>
        <ForgivenessBar turnsUsed={turnsUsed} score={score} emotion={emotion} delta={lastDelta} deltaKey={turnsUsed} isHighlighted={shownStep === 'score'} />
      </header>

      <ol aria-label="Cuộc trò chuyện" className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {scenario.situation && (
          <li className="mx-auto max-w-[90%] rounded-card bg-surface-high px-4 py-2 text-center text-sm text-ink-muted">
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

      {error && (
        <p
          role="alert"
          className="mx-4 mb-2 rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious"
        >
          😵 {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="relative flex items-end gap-2 bg-surface px-4 pt-2 pb-4">
        {shownStep && onTutorialDone && <Tutorial step={shownStep} onStep={setTutorialStep} onDone={onTutorialDone} />}
        <HintPanel
          scenarioId={scenario.id}
          gameId={game?.gameId}
          history={lines.map(({ role, text }) => ({ role, text }))}
          score={score}
          disabled={pending}
          isHighlighted={shownStep === 'hint'}
          onAsk={onTutorialDone}
          onUse={(suggestion) => {
            setInput(suggestion.slice(0, GAME.MAX_MESSAGE_LENGTH))
            inputRef.current?.focus()
          }}
        />
        <div className="flex min-w-0 flex-1 flex-col rounded-input bg-card px-4 py-2 shadow-card focus-within:outline-2 focus-within:outline-primary">
          <label htmlFor="chat-input" className="sr-only">
            Tin nhắn của bạn
          </label>
          <input
            id="chat-input"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={GAME.MAX_MESSAGE_LENGTH}
            placeholder={`Nhắn gì đó cho ${scenario.partnerName}…`}
            autoComplete="off"
            className="min-h-8 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted"
          />
          <span className="self-end text-sm text-ink-muted" aria-hidden="true">
            {input.length}/{GAME.MAX_MESSAGE_LENGTH}
          </span>
        </div>
        <button
          type="submit"
          disabled={!canSend}
          className="min-h-11 shrink-0 rounded-input bg-primary px-5 font-bold text-card shadow-press transition-colors enabled:hover:bg-primary-hover active:translate-y-1 active:shadow-none disabled:bg-surface-high disabled:text-ink-muted disabled:shadow-none"
        >
          Gửi
        </button>
      </form>
    </div>
  )
}
