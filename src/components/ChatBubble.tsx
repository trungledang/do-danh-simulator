import type { ReactNode } from 'react'
import type { ChatMessage } from '../../shared/contract'
import { fill } from '../i18n'
import { reasonTone, type ReasonTone } from '../lib/reasons'
import { useDictionary } from '../lib/uiLang'

type Props =
  | {
      role: ChatMessage['role']
      text: string
      reasons?: string[]
      /** "Đã xem" dưới bubble người chơi */
      seen?: boolean
      typing?: false
      partnerName?: string
      /** nút nhỏ cạnh tin của người chơi (v3.0 W2: "Thử câu khác"); chuột thì hiện khi rê/focus, chạm thì luôn hiện */
      action?: ReactNode
    }
  | { role: 'partner'; typing: true; partnerName: string; text?: undefined; reasons?: undefined; seen?: undefined; action?: undefined }

const CHIP: Record<ReasonTone, string> = {
  good: 'bg-emotion-happy-soft text-emotion-happy',
  neutral: 'bg-surface-high text-ink-muted',
  bad: 'bg-emotion-furious-soft text-emotion-furious',
  wish: 'bg-primary-soft text-primary font-bold',
}

const partnerBubbles = (text: string) => {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l !== '')
  return lines.length > 0 ? lines : [text]
}

export default function ChatBubble(props: Props) {
  const isUser = props.role === 'user'
  const t = useDictionary().common

  return (
    <li className={`group flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`relative flex max-w-[85%] flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}>
        {props.typing ? (
          <div
            role="status"
            className="rounded-bubble rounded-bl-bubble-tail bg-card px-bubble-x py-bubble-y text-sm text-ink-muted shadow-card"
          >
            {fill(t.typing, { name: props.partnerName })}
            <span aria-hidden="true" className="ml-2 tracking-widest motion-safe:animate-pulse">
              •••
            </span>
          </div>
        ) : isUser ? (
          // Màu và độ gọn theo kiểu chat trong cài đặt (warm/zalo): token bubble-user, spacing-bubble-* ở src/index.css
          <p data-content className="rounded-bubble rounded-br-bubble-tail bg-bubble-user px-bubble-x py-bubble-y text-base whitespace-pre-wrap text-on-bubble-user shadow-card">
            {props.text}
          </p>
        ) : (
          // v3.0 W1: một lượt của nhân vật có thể gồm vài tin, lưu nối bằng xuống dòng. Mỗi dòng là một bong bóng.
          <div data-content className="flex flex-col items-start gap-1">
            {partnerBubbles(props.text).map((line, i, all) => (
              <p
                key={i}
                className={`rounded-bubble bg-card px-bubble-x py-bubble-y text-base text-ink shadow-card motion-safe:animate-message-in ${
                  i === all.length - 1 ? 'rounded-bl-bubble-tail' : ''
                }`}
              >
                {line}
              </p>
            ))}
          </div>
        )}
        {props.seen && <span className="px-1 text-sm text-ink-muted">{t.seen}</span>}
        {props.action}
        {props.reasons && props.reasons.length > 0 && (
          <ul aria-label={t.reasonsLabel} className="flex flex-wrap gap-1.5">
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
