import type { ChatMessage } from '../../shared/contract'
import { reasonTone, type ReasonTone } from '../lib/reasons'

type Props =
  | {
      role: ChatMessage['role']
      text: string
      reasons?: string[]
      /** "Đã xem" dưới bubble người chơi */
      seen?: boolean
      typing?: false
      partnerName?: string
    }
  | { role: 'partner'; typing: true; partnerName: string; text?: undefined; reasons?: undefined; seen?: undefined }

const CHIP: Record<ReasonTone, string> = {
  good: 'bg-emotion-happy-soft text-emotion-happy',
  neutral: 'bg-surface-high text-ink-muted',
  bad: 'bg-emotion-furious-soft text-emotion-furious',
  wish: 'bg-primary-soft text-primary font-bold',
}

export default function ChatBubble(props: Props) {
  const isUser = props.role === 'user'

  return (
    <li className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[85%] flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}>
        {props.typing ? (
          <div
            role="status"
            className="rounded-bubble rounded-bl-bubble-tail bg-card px-4 py-3 text-sm text-ink-muted shadow-card"
          >
            {props.partnerName} đang gõ…
            <span aria-hidden="true" className="ml-2 tracking-widest motion-safe:animate-pulse">
              •••
            </span>
          </div>
        ) : (
          <p
            className={`rounded-bubble px-4 py-3 text-base whitespace-pre-wrap shadow-card ${
              isUser
                ? 'rounded-br-bubble-tail bg-primary text-card'
                : 'rounded-bl-bubble-tail bg-card text-ink'
            }`}
          >
            {props.text}
          </p>
        )}
        {props.seen && <span className="px-1 text-sm text-ink-muted">Đã xem</span>}
        {props.reasons && props.reasons.length > 0 && (
          <ul aria-label="Vì sao được/mất điểm" className="flex flex-wrap gap-1.5">
            {props.reasons.map((r, i) => {
              const tone = reasonTone(r)
              return (
                <li
                  key={i}
                  data-tone={tone}
                  className={`rounded-chip px-2.5 py-0.5 text-sm font-semibold ${CHIP[tone]}`}
                >
                  {r}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}
