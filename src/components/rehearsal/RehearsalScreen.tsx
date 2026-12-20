import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { EMAIL_LIMITS, GAME, type AutopsyRequest, type ChatMessage, type HintResponse, type PlaybookCard, type RehearsalState, type RehearsalTurnResponse, type SafetyNotice } from '../../../shared/contract'
import { PATIENCE } from '../../../shared/rules'
import { fill, labText, practiceText, uiText, type UiLang } from '../../i18n'
import { ApiRequestError, hasStatus } from '../../lib/apiError'
import { buildAutopsyRequest } from '../../lib/autopsy'
import { findScenario } from '../../../shared/scenarios'
import { isBlockedEnding } from '../../lib/blocked'
import { ICON_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { EMOTIONS } from '../../lib/emotion'
import { REAL_PACING, sleep, type Pacing } from '../../lib/pacing'
import { newVaultId, privacyVault } from '../../lib/privacyVault'
import { displayReasons } from '../../lib/reasons'
import { forkRehearsal, getRehearsalTree, postRehearsalHint, postRehearsalTurn } from '../../lib/rehearsalApi'
import {
  activePath,
  bubbleTexts,
  compareBranchesInTree,
  sideOfTurn,
  stateOfTurn,
  turnsFromTree,
  type BranchComparison,
  type BranchSide,
  type ChatTurn,
} from '../../lib/rehearsalTree'
import { isMotionReduced } from '../../lib/useSettings'
import BlockedComposer from '../BlockedComposer'
import Sheet from '../Sheet'
import ChatBubble from '../ChatBubble'
import ForgivenessBar from '../ForgivenessBar'
import ConfirmDialog from '../ConfirmDialog'
import AutopsySheet from '../lab/AutopsySheet'
import NotebookScreen from '../lab/NotebookScreen'
import LabToolsSheet from '../lab/LabToolsSheet'
import PlaybookSheet from '../lab/PlaybookSheet'
import PlaybookTip from '../lab/PlaybookTip'
import SafetyPanel from '../SafetyPanel'
import BranchDiffSheet from './BranchDiffSheet'
import PreSendScreen from '../practice/PreSendScreen'
import EmailCard from './EmailCard'
import EmailComposer from './EmailComposer'
import { useUiLang } from '../../lib/uiLang'

/** Lúc mở màn: trạng thái phiên, câu mở đầu và các lượt đã có (mở lại phiên có lưu). */
export interface RehearsalStart {
  state: RehearsalState
  opening: string
  turns?: ChatTurn[]
}

interface Props {
  start: RehearsalStart
  /** đoạn chat thật nhập từ ảnh hoặc dán, hiện mờ ở đầu để nhớ bối cảnh (không rẽ nhánh được) */
  context?: ChatMessage[]
  onBack: () => void
  /** phiên không lưu đã có lượt: rời màn là mất, App hỏi lại trước khi rời */
  onUnsavedChange?: (hasUnsaved: boolean) => void
  settingsButton?: ReactNode
  /** nhịp "Đã xem" / "đang gõ…"; test truyền 0ms */
  pacing?: Pacing
  /** W4: lưu câu viết lại vào sổ tay chỉ khi đã đăng nhập */
  isLoggedIn?: boolean
  /** W4: ngôn ngữ giao diện của phòng phân tích tâm lý */
  uiLang?: UiLang
  /** W4: phiên mở từ "Thử áp dụng" của một thẻ chiêu: hiện mẹo trên ô nhập */
  tip?: PlaybookCard
  /** W4: "Thử áp dụng" một thẻ khác ngay trong phòng tập (App mở phiên mới); ném lỗi thì màn báo lỗi */
  onTryCard?: (card: PlaybookCard) => Promise<void>
}

/** Lượt trên màn: thêm số bong bóng đã hiện và trạng thái phiên NGAY TRƯỚC lượt (để phiên không lưu tự rẽ nhánh). */
interface TurnView extends ChatTurn {
  shown: number
  before?: RehearsalState
}

interface Fork {
  index: number
  previous: BranchSide
  /** phiên có lưu: nút tin đã bỏ, để đọc lại hai nhánh từ cây */
  forkedNodeId?: string
}

type Phase = 'idle' | 'seen' | 'typing' | 'forking'

/** mặc định cố định (không tạo mảng mới mỗi lần vẽ) để effect chép vào kho không chạy lại vô cớ */
const NO_CONTEXT: ChatMessage[] = []

const fullView = (t: ChatTurn): TurnView => ({ ...t, shown: t.replies.length })

/** Câu báo lỗi nhẹ nhàng: lỗi có câu rõ ràng của server thì giữ, AI lỗi thì nói chung chung (theo ngôn ngữ giao diện). */
function friendlyError(err: unknown, lang: UiLang): string {
  const aiBusy = uiText(lang).common.aiBusy
  if (hasStatus(err, 400, 401, 403, 404, 409, 429)) return err.message
  if (err instanceof ApiRequestError) return aiBusy
  return err instanceof Error ? err.message : aiBusy
}

export default function RehearsalScreen({
  start,
  context = NO_CONTEXT,
  onBack,
  onUnsavedChange,
  settingsButton,
  pacing = REAL_PACING,
  isLoggedIn = false,
  uiLang: uiLangProp,
  tip,
  onTryCard,
}: Props) {
  const contextLang = useUiLang()
  const uiLang = uiLangProp ?? contextLang
  const text = practiceText(uiLang)
  const lab = labText(uiLang)
  const dict = uiText(uiLang)
  const t = dict.rehearsal
  const [session, setSession] = useState<RehearsalState>(start.state)
  const [opening, setOpening] = useState(start.opening)
  const [turns, setTurns] = useState<TurnView[]>(() => (start.turns ?? []).map(fullView))
  const [pending, setPending] = useState<{ message: string; subject?: string } | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [input, setInput] = useState('')
  /** kênh email: tiêu đề thư đang soạn (sau mỗi thư trả lời thì điền sẵn "Re: …") */
  const [subject, setSubject] = useState('')
  const [error, setError] = useState<{ message: string; canReload: boolean } | null>(null)
  const [safety, setSafety] = useState<SafetyNotice | null>(null)
  const [lastDelta, setLastDelta] = useState<number | undefined>()
  const [secretWish, setSecretWish] = useState<string | undefined>()
  const [fork, setFork] = useState<Fork | null>(null)
  const [loadComparison, setLoadComparison] = useState<(() => Promise<BranchComparison>) | null>(null)
  const [draft, setDraft] = useState<{ source: string; message: string; subject?: string } | null>(null)
  /** Chữ đang sửa theo từng câu gốc: đóng Sheet rồi mở lại vẫn còn. Chỉ giữ trong bộ nhớ của phiên. */
  const editedDrafts = useRef(new Map<string, string>())
  function openDraft(message: string, subject?: string) {
    setIsToolsOpen(false)
    setLoadComparison(null)
    setDraft({ source: message, message: editedDrafts.current.get(message) ?? message, subject })
  }
  /** W4: công cụ tập và phân tích sau trận mở trong Sheet */
  const [hint, setHint] = useState<HintResponse | 'loading' | 'failed' | null>(null)
  const hintId = useRef(0)
  const advisor = dict.game.hint
  async function askHint() {
    const id = ++hintId.current
    setHint('loading')
    const { sessionId, token, memory, turnIndex } = session
    try {
      const result = await postRehearsalHint(sessionId ? { sessionId, turnIndex } : { token, memory, turnIndex })
      if (id === hintId.current) setHint(result)
    } catch {
      if (id === hintId.current) setHint('failed')
    }
  }
  function closeHint() {
    hintId.current++
    setHint(null)
  }

  const [isNotebookOpen, setIsNotebookOpen] = useState(false)
  const closeNotebook = () => setIsNotebookOpen(false)
  const [isToolsOpen, setIsToolsOpen] = useState(false)
  const [autopsyRequest, setAutopsyRequest] = useState<AutopsyRequest | null>(null)
  const [isPlaybookOpen, setIsPlaybookOpen] = useState(false)
  const [cardToConfirm, setCardToConfirm] = useState<PlaybookCard | null>(null)
  const [isTipVisible, setIsTipVisible] = useState(tip !== undefined)
  const inputRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)
  useEffect(() => {
    if (focusRequest === 0) return
    const field = inputRef.current ?? bodyRef.current
    field?.focus() // sau khi rẽ nhánh: ô nhập có sẵn câu cũ, chọn hết để gõ đè
    field?.select()
  }, [focusRequest])
  const threadRef = useRef<HTMLOListElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const isSaved = session.sessionId !== undefined
  const isEmail = session.channel === 'email'
  const maxLength = isEmail ? EMAIL_LIMITS.body : GAME.MAX_MESSAGE_LENGTH
  const busy = phase !== 'idle'
  const isTalk = session.goalType === 'difficult_talk'
  const isOver = session.status !== 'playing'
  const isPaused = safety !== null
  const langs = { uiLang, chatLang: session.chatLang } as const
  const mood = EMOTIONS[session.emotion]
  const message = input.trim()
  const canSend = !busy && !isPaused && !isOver && message.length > 0 && message.length <= maxLength
  const hasComparison = fork !== null && turns.length > fork.index && !busy && turns[fork.index].shown >= turns[fork.index].replies.length

  useEffect(() => {
    onUnsavedChange?.(!isSaved && turns.length > 0)
  }, [isSaved, turns.length, onUnsavedChange])

  useEffect(() => {
    if (isEmail && phase === 'idle' && turns.length) {
      // Bắt đầu từ lá thư vừa soi. Cuộn xuống đáy sẽ che mất X-Ray dưới thanh điểm.
      threadRef.current?.querySelectorAll('article[data-sent]').item(turns.length - 1)?.scrollIntoView?.({ block: 'start' })
      return
    }
    endRef.current?.scrollIntoView?.({ behavior: isMotionReduced() ? 'auto' : 'smooth', block: 'end' })
  }, [turns, phase, pending, isEmail])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSend) return
    const before = session
    const subjectText = subject.trim()
    setError(null)
    setPending(isEmail ? { message, subject: subjectText } : { message })
    setInput('')
    setSubject('')
    setPhase('seen')
    const turnBody = isEmail ? { message, subject: subjectText, turnIndex: before.turnIndex } : { message, turnIndex: before.turnIndex }
    const request = postRehearsalTurn(
      before.sessionId ? { sessionId: before.sessionId, ...turnBody } : { token: before.token, memory: before.memory, ...turnBody },
    )
    request.catch(() => {}) // tránh unhandled rejection khi đang chờ "Đã xem"

    await sleep(pacing.seenMs)
    if (!alive.current) return
    setPhase('typing')
    const typingStart = Date.now()

    let res: RehearsalTurnResponse
    try {
      res = await request
    } catch (err) {
      if (!alive.current) return
      setPending(null)
      setInput((cur) => cur || message) // không mất câu đã gõ
      if (isEmail) setSubject((cur) => cur || subjectText)
      setError({ message: friendlyError(err, uiLang), canReload: isSaved && hasStatus(err, 409) })
      setPhase('idle')
      return
    }
    if (res.safety) {
      // Lượt không tính, không vào lịch sử: phiên giữ nguyên, hiện bảng hỗ trợ.
      setPending(null)
      setSafety(res.safety)
      setPhase('idle')
      return
    }

    // Email: nhân vật trả lời bằng một bức thư, giữ nguyên các đoạn.
    const replies = isEmail ? [res.reply || bubbleTexts(res.bubbles, res.reply).join('\n')] : bubbleTexts(res.bubbles, res.reply)
    await sleep(pacing.typingMs(replies[0]) - (Date.now() - typingStart))
    if (!alive.current) return
    const turn: TurnView = {
      user: message,
      userNodeId: res.userNodeId,
      replies,
      shown: 1,
      delta: res.delta,
      reasonCodes: res.reasonCodes,
      score: res.score,
      patience: res.patience,
      before: before.sessionId ? undefined : before,
      ...(isEmail && { subject: subjectText, replySubject: res.replySubject, xray: res.xray }),
    }
    const index = turns.length
    // Tin đầu hiện cùng điểm mới, các tin sau mỗi tin một nhịp "đang gõ…", lý do hiện khi nhắn xong.
    setTurns((prev) => [...prev, turn])
    setPending(null)
    if (isEmail) setSubject((cur) => cur || (res.replySubject ?? '').slice(0, EMAIL_LIMITS.subject))
    setSession(stateOfTurn(res, before))
    setLastDelta(res.delta)
    for (let i = 1; i < replies.length; i++) {
      await sleep(pacing.typingMs(replies[i]))
      if (!alive.current) return
      setTurns((prev) => prev.map((t, j) => (j === index ? { ...t, shown: i + 1 } : t)))
    }
    setPhase('idle')
    if (res.status !== 'playing') setSecretWish(res.secretWish)
  }

  /** Lùi về ngay trước tin thứ `index` của người chơi để gõ câu khác. */
  async function handleFork(index: number) {
    const target = turns[index]
    if (!target || busy || isPaused) return
    setError(null)
    if (!session.sessionId) {
      if (!target.before) return
      // Phiên không lưu: dùng lại token và trí nhớ của lúc đó (token cũ còn hợp lệ 24 giờ, server soát turnIndex).
      setSession(target.before)
      setTurns(turns.slice(0, index))
      afterFork({ index, previous: sideOfTurn(target) }, target)
      return
    }
    const sessionId = session.sessionId
    setPhase('forking')
    try {
      let nodeId = target.userNodeId
      if (!nodeId) {
        // Server không gửi id nút ở lượt đó: đọc cây để tìm tin thứ index trên nhánh đang chọn.
        const tree = await getRehearsalTree(sessionId)
        nodeId = activePath(tree.nodes, tree.activeNodeId).filter((n) => n.role === 'user')[index]?.id
      }
      if (!nodeId) throw new Error(t.forkNotFound)
      const tree = await forkRehearsal(sessionId, { nodeId })
      if (!alive.current) return
      const rebuilt = turnsFromTree(tree)
      setSession(tree.state)
      setOpening(rebuilt.opening || opening)
      setTurns(rebuilt.turns.map(fullView))
      afterFork({ index, previous: sideOfTurn(target), forkedNodeId: nodeId }, target)
    } catch (err) {
      if (alive.current) setError({ message: friendlyError(err, uiLang), canReload: hasStatus(err, 409) })
    } finally {
      if (alive.current) setPhase('idle')
    }
  }

  function afterFork(next: Fork, old: ChatTurn) {
    setFork(next)
    setLastDelta(undefined)
    setSecretWish(undefined)
    setInput(old.user) // giữ câu cũ để sửa một chút, hoặc xoá đi gõ câu khác
    if (isEmail) setSubject(old.subject ?? '')
    setFocusRequest((n) => n + 1)
  }

  /** 409 ở phiên có lưu (tab khác đã chơi tiếp): đọc lại nhánh đang chọn từ server. */
  async function reloadSaved() {
    if (!session.sessionId) return
    setPhase('forking')
    try {
      const tree = await getRehearsalTree(session.sessionId)
      if (!alive.current) return
      const rebuilt = turnsFromTree(tree)
      setSession(tree.state)
      setOpening(rebuilt.opening || opening)
      setTurns(rebuilt.turns.map(fullView))
      setFork(null)
      setError(null)
    } catch (err) {
      if (alive.current) setError({ message: friendlyError(err, uiLang), canReload: true })
    } finally {
      if (alive.current) setPhase('idle')
    }
  }

  function openComparison() {
    if (!fork || !hasComparison) return
    const local: BranchComparison = { previous: fork.previous, current: sideOfTurn(turns[fork.index]) }
    const { sessionId } = session
    const { forkedNodeId } = fork
    // Phiên có lưu đọc hai nhánh từ cây trên server (đúng như đã lưu); đọc không ra thì dùng bản trên máy.
    setLoadComparison(() => async () => {
      if (!sessionId || !forkedNodeId) return local
      return compareBranchesInTree(await getRehearsalTree(sessionId), forkedNodeId) ?? local
    })
  }

  /** Phân tích các tin trên nhánh đang hiện (phiên có lưu: server tự đọc nhánh đang chọn). */
  function openAutopsy() {
    setIsToolsOpen(false)
    setAutopsyRequest(buildAutopsyRequest(session, turns))
  }

  /** Thẻ chiêu mở trong phòng tập: đang tập dở thì hỏi lại trước khi sang phiên mới. */
  async function handleTryCard(card: PlaybookCard) {
    if (!onTryCard) return
    if (turns.length > 0 && !isOver) {
      setIsPlaybookOpen(false)
      setCardToConfirm(card)
      return
    }
    await onTryCard(card) // lỗi để PlaybookSheet báo
  }

  async function confirmTryCard() {
    const card = cardToConfirm
    setCardToConfirm(null)
    if (!card || !onTryCard) return
    try {
      await onTryCard(card)
    } catch (err) {
      if (alive.current) setError({ message: friendlyError(err, uiLang), canReload: false })
    }
  }

  const patienceMax = session.patienceMax ?? (isEmail ? EMAIL_LIMITS.maxTurns : PATIENCE.max)
  const subtitle =
    session.mode === 'ranked' && session.patience !== null ? (
      <>
        <span aria-hidden="true">{fill(isEmail ? text.letters : text.patience, { left: session.patience, max: patienceMax })}</span>
        <span className="sr-only">
          {fill(isEmail ? t.lettersSr : t.patienceSr, { left: session.patience, max: patienceMax })}
        </span>
      </>
    ) : (
      fill(isEmail ? text.unlimitedLetters : text.unlimitedTurns, { turns: session.turnIndex })
    )

  /** Nút rẽ nhánh dưới tin/thư của người chơi */
  const forkButton = (turn: TurnView, i: number) =>
    (isSaved || turn.before) && (
      <button
        type="button"
        onClick={() => void handleFork(i)}
        disabled={busy || isPaused}
        aria-label={
          isEmail ? fill(t.tryAgainForLetter, { subject: turn.subject || turn.user.slice(0, 40) }) : fill(t.tryAgainFor, { message: turn.user })
        }
        className={
          isEmail
            ? 'min-h-11 shrink-0 rounded-chip px-3 text-sm font-semibold whitespace-nowrap text-primary transition-colors enabled:hover:bg-primary-soft disabled:text-ink-muted'
            : '-mt-1 min-h-11 shrink-0 rounded-chip px-3 text-sm font-semibold whitespace-nowrap text-primary transition-colors enabled:hover:bg-primary-soft disabled:text-ink-muted pointer-fine:absolute pointer-fine:top-0 pointer-fine:right-full pointer-fine:mt-0 pointer-fine:mr-1 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 motion-safe:transition-opacity'
        }
      >
        {t.tryAgain}
      </button>
    )

  const lastTurn = turns.at(-1)
  const isRevealing = busy || (lastTurn !== undefined && lastTurn.shown < lastTurn.replies.length)
  // W4: bị block (câu quá đáng, điểm về 0) thì khung nhập thành thanh khoá; "Thử câu khác" ở tin trên vẫn dùng được.
  const situation = findScenario(session.scenarioId, session.chatLang)?.situation
  const isBlocked = !isRevealing && isBlockedEnding({ status: session.status, score: session.score, reasonCodes: lastTurn?.reasonCodes }, 'rehearsal')

  // W4 (F65): phiên không lưu vào tài khoản được chép vào kho riêng tư trên máy sau mỗi lượt đã hiện xong, để đọc lại.
  // Không chép token hay trí nhớ: bản chép chỉ để đọc. Ghi lỗi (trình duyệt chặn IndexedDB) thì bỏ qua, vẫn tập được.
  const vaultId = useRef<string | null>(null)
  useEffect(() => {
    if (isSaved || isRevealing || turns.length === 0) return
    vaultId.current ??= newVaultId()
    privacyVault
      .save({
        id: vaultId.current,
        partnerName: session.partnerName,
        avatar: session.avatar,
        channel: session.channel,
        chatLang: session.chatLang,
        mode: session.mode,
        status: session.status,
        score: session.score,
        opening,
        ...(context.length > 0 && { context }),
        turns: turns.map((t) => ({
          user: t.user,
          replies: t.replies,
          delta: t.delta,
          reasonCodes: t.reasonCodes,
          ...(t.subject !== undefined && { subject: t.subject }),
          ...(t.replySubject !== undefined && { replySubject: t.replySubject }),
        })),
      })
      .catch(() => {})
  }, [isSaved, isRevealing, turns, session, opening, context])
  const canAnalyze = turns.length > 0 && !isRevealing

  return (
    <div className={`mx-auto flex h-dvh w-full flex-col bg-surface ${isEmail ? 'max-w-[720px]' : 'max-w-[600px]'}`}>
      <header className="sticky top-0 z-10 flex flex-col gap-3 bg-surface px-4 pt-3 pb-3">
        <div className="flex items-center gap-1 min-[480px]:gap-2">
          <button type="button" onClick={onBack} aria-label={t.leave} className={ICON_BUTTON}>
            ←
          </button>
          <span aria-hidden="true" className={`hidden size-12 shrink-0 place-items-center rounded-chip text-2xl min-[480px]:grid ${mood.soft}`}>
            {session.avatar || '🙂'}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 lang={session.chatLang} className="text-base font-bold break-words text-ink min-[480px]:text-xl">
              {session.partnerName}
            </h1>
            <span
              title={dict.common.emotions[session.emotion]}
              className={`max-w-full self-start truncate rounded-chip px-1.5 py-0.5 text-sm font-semibold whitespace-nowrap min-[480px]:px-2.5 ${mood.soft} ${mood.text}`}
            >
              {mood.emoji} {dict.common.emotions[session.emotion]}
            </span>
          </div>
          {!isOver && !isPaused && (
            <button type="button" aria-label={advisor.ask} onClick={() => void askHint()} disabled={busy}
              className="min-h-11 shrink-0 rounded-chip bg-primary-soft px-2 text-sm font-bold text-primary enabled:hover:bg-primary-soft-hover disabled:text-ink-muted">
              {advisor.title}
            </button>
          )}
          <button type="button" onClick={() => setIsToolsOpen(true)} aria-label={lab.tools.open}
            className="min-h-11 min-w-11 shrink-0 rounded-chip px-1 text-sm font-semibold text-primary hover:bg-primary-soft">
            {lab.tools.label}
          </button>
          {settingsButton}
        </div>
        <ForgivenessBar
          label={isTalk ? t.talkScore : undefined}
          turnsUsed={session.turnIndex}
          score={session.score}
          emotion={session.emotion}
          delta={lastDelta}
          deltaKey={turns.length}
          subtitle={subtitle}
        />
        {hasComparison && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-surface-low px-4 py-1">
            <span className="min-w-0 text-sm text-ink-muted">{t.forkedNote}</span>
            <button type="button" onClick={openComparison} className={TEXT_BUTTON}>
              {t.compare}
            </button>
          </div>
        )}
      </header>

      <ol ref={threadRef} aria-label={dict.common.conversation}
        className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 ${isEmail ? 'gap-5 pt-6' : 'gap-3 pt-4'}`}>
        {/* R3 (F78): kịch bản có sẵn thì kể bối cảnh trước, người chơi mới biết mình đã làm gì sai */}
        {situation && (
          <li lang={session.chatLang} className="mx-auto max-w-[90%] rounded-card bg-surface-high px-4 py-2 text-center text-sm text-ink-muted">
            {situation}
          </li>
        )}
        {context.length > 0 && (
          <>
            <li className="mx-auto rounded-chip bg-surface-high px-3 py-1 text-sm text-ink-muted">{t.contextStart}</li>
            {context.map((m, i) => (
              <ChatBubble key={`c${i}`} role={m.role} text={m.text} />
            ))}
            <li className="mx-auto rounded-chip bg-surface-high px-3 py-1 text-sm text-ink-muted">{t.contextEnd}</li>
          </>
        )}
        {isEmail ? (
          <>
            {opening && <EmailCard from="partner" partnerName={session.partnerName} body={opening} isOpening />}
            {turns.map((turn, i) => [
              <EmailCard
                key={`u${i}`}
                from="user"
                partnerName={session.partnerName}
                subject={turn.subject}
                body={turn.user}
                xray={turn.xray}
                action={forkButton(turn, i)}
              />,
              turn.replies.length > 0 && (
                <EmailCard
                  key={`p${i}`}
                  from="partner"
                  partnerName={session.partnerName}
                  subject={turn.replySubject ?? `Re: ${turn.subject || session.partnerName}`}
                  body={turn.replies.join('\n')}
                  reasons={displayReasons({ reasonCodes: turn.reasonCodes }, langs)}
                />
              ),
            ])}
            {pending !== null && (
              <EmailCard from="user" partnerName={session.partnerName} subject={pending.subject} body={pending.message} status={t.sent} />
            )}
            {phase === 'typing' && (
              <li role="status" className="rounded-card bg-surface-low px-4 py-3 text-sm text-ink-muted">
                ✍️ {fill(t.writingReply, { name: session.partnerName })}
              </li>
            )}
          </>
        ) : (
          <>
            {opening && <ChatBubble role="partner" text={opening} />}
            {turns.map((turn, i) => {
              const isDone = turn.shown >= turn.replies.length
              return [
                <ChatBubble key={`u${i}`} role="user" text={turn.user} action={forkButton(turn, i)} />,
                turn.replies.length > 0 && (
                  <ChatBubble
                    key={`p${i}`}
                    role="partner"
                    text={turn.replies.slice(0, turn.shown).join('\n')}
                    reasons={isDone ? displayReasons({ reasonCodes: turn.reasonCodes }, langs) : undefined}
                  />
                ),
              ]
            })}
            {pending !== null && <ChatBubble role="user" text={pending.message} seen />}
            {phase === 'typing' && <ChatBubble role="partner" typing partnerName={session.partnerName} />}
          </>
        )}
        {isOver && !isRevealing && (
          <li>
            <section
              aria-labelledby="rehearsal-result"
              className={`flex flex-col gap-2 rounded-card px-4 py-4 shadow-card ${session.status === 'won' ? 'bg-emotion-happy-soft' : 'bg-card'}`}
            >
              <h2 id="rehearsal-result" className="text-base font-bold break-words text-ink min-[480px]:text-xl">
                {session.status === 'won' ? isTalk ? t.talkWon : fill(t.won, { name: session.partnerName }) : session.status === 'lost' ? isTalk ? t.talkLost : fill(t.lost, { name: session.partnerName }) : t.halted}
              </h2>
              {secretWish && (
                <p className="text-base text-ink">
                  <span className="font-semibold">{fill(t.secretWish, { name: session.partnerName })}</span> <span data-content>{secretWish}</span>
                </p>
              )}
              <p className="text-sm text-ink-muted">{t.forkHint}</p>
              <div className="flex flex-wrap gap-2">
                {session.status !== 'halted_safety' && turns.length > 0 && (
                  <button type="button" onClick={openAutopsy} className={PRIMARY_BUTTON}>
                    {lab.autopsy.open}
                  </button>
                )}
                <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
                  {t.leave}
                </button>
              </div>
            </section>
          </li>
        )}
        <div ref={endRef} />
      </ol>

      {safety && (
        <SafetyPanel
          notice={safety}
          onContinue={() => {
            setSafety(null)
            ;(inputRef.current ?? bodyRef.current)?.focus()
          }}
        />
      )}

      {error && (
        <div role="alert" className="mx-4 mb-2 flex flex-wrap items-center gap-2 rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
          <span className="min-w-0 flex-1 break-words">😵 {error.message}</span>
          {error.canReload && (
            <button type="button" onClick={() => void reloadSaved()} className={TEXT_BUTTON}>
              {t.reloadSession}
            </button>
          )}
        </div>
      )}

      {tip && isTipVisible && !isOver && <PlaybookTip card={tip} uiLang={uiLang} onDismiss={() => setIsTipVisible(false)} />}

      {isBlocked ? (
        <BlockedComposer />
      ) : isEmail ? (
        <EmailComposer
          partnerName={session.partnerName}
          subject={subject}
          onSubjectChange={setSubject}
          body={input}
          onBodyChange={setInput}
          onSubmit={handleSubmit}
          canSend={canSend}
          isDisabled={isPaused || isOver}
          isOver={isOver}
          bodyRef={bodyRef}
        />
      ) : (
        <form onSubmit={handleSubmit} className="flex items-end gap-2 bg-surface px-4 pt-2 pb-4">
          <div className="flex min-w-0 flex-1 flex-col rounded-input bg-card px-4 py-2 shadow-card focus-within:outline-2 focus-within:outline-primary">
            <label htmlFor="rehearsal-input" className="sr-only">
              {dict.common.yourMessage}
            </label>
            <input
              id="rehearsal-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={GAME.MAX_MESSAGE_LENGTH}
              placeholder={isOver ? t.overPlaceholder : fill(dict.common.messagePlaceholder, { name: session.partnerName })}
              autoComplete="off"
              disabled={isPaused || isOver}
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
            {dict.common.send}
          </button>
        </form>
      )}

      {hint && (
        <Sheet title={advisor.title} onClose={closeHint}>
          {hint === 'loading' ? <p role="status">{advisor.thinking}</p> : hint === 'failed' ? (
            <div>
              <p role="alert">{advisor.busy}</p>
              <button type="button" className={TEXT_BUTTON} onClick={() => void askHint()}>{dict.common.retry}</button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <p lang={session.chatLang} className="rounded-input bg-card p-4 break-words text-ink">{hint.suggestion}</p>
              <p lang={session.chatLang} className="text-sm break-words text-ink-muted">{hint.why}</p>
              <button type="button" className={PRIMARY_BUTTON} onClick={() => {
                setInput(hint.suggestion.slice(0, maxLength))
                closeHint()
                setFocusRequest((n) => n + 1)
              }}>{advisor.use}</button>
            </div>
          )}
        </Sheet>
      )}

      {isNotebookOpen && (
        <Sheet title={lab.notebook.title} onClose={closeNotebook}>
          <NotebookScreen embedded isLoggedIn={isLoggedIn} uiLang={uiLang} dossierId={session.dossierId}
            onBack={closeNotebook} onSignIn={closeNotebook} onSessionExpired={() => {
              closeNotebook()
              setError({ message: lab.common.sessionExpired, canReload: false })
            }} />
        </Sheet>
      )}
      {isToolsOpen && (
        <LabToolsSheet
          uiLang={uiLang}
          onDraft={lastTurn && canAnalyze && !isPaused && session.status !== 'halted_safety' ? () => openDraft(lastTurn.user, lastTurn.subject) : undefined}
          canAnalyze={canAnalyze}
          onAnalyze={openAutopsy}
          onNotebook={isLoggedIn ? () => {
            setIsToolsOpen(false)
            setIsNotebookOpen(true)
          } : undefined}
          onOpenPlaybook={
            onTryCard &&
            (() => {
              setIsToolsOpen(false)
              setIsPlaybookOpen(true)
            })
          }
          onClose={() => setIsToolsOpen(false)}
        />
      )}
      {isPlaybookOpen && <PlaybookSheet uiLang={uiLang} isLoggedIn={isLoggedIn} onTry={handleTryCard} onClose={() => setIsPlaybookOpen(false)} />}
      {cardToConfirm && (
        <ConfirmDialog
          title={lab.playbook.leaveTitle}
          description={isSaved ? lab.playbook.leaveSaved : lab.playbook.leaveUnsaved}
          confirmLabel={lab.playbook.leaveConfirm}
          cancelLabel={lab.playbook.leaveCancel}
          onConfirm={() => void confirmTryCard()}
          onCancel={() => setCardToConfirm(null)}
        />
      )}
      {autopsyRequest && (
        <AutopsySheet request={autopsyRequest} uiLang={uiLang} isLoggedIn={isLoggedIn} dossierId={session.dossierId} onClose={() => setAutopsyRequest(null)} />
      )}

      {loadComparison && (
        <BranchDiffSheet partnerName={session.partnerName} chatLang={session.chatLang} load={loadComparison} onDraft={openDraft} onClose={() => setLoadComparison(null)} />
      )}
      {draft !== null && (
        <Sheet title={dict.practiceUi.presend.title} onClose={() => setDraft(null)}>
          <PreSendScreen
            initial={{ message: draft.message, subject: draft.subject, channel: session.channel, goalType: session.goalType, chatLang: session.chatLang }}
            onDraftChange={(text) => editedDrafts.current.set(draft.source, text)}
            onBack={() => setDraft(null)}
          />
        </Sheet>
      )}
    </div>
  )
}
