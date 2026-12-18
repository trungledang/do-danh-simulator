import type { ReactNode } from 'react'
import type { XRayHighlight } from '../../../shared/contract'
import { fill } from '../../i18n'
import { REASON_CHIP, reasonTone } from '../../lib/reasons'
import { useDictionary } from '../../lib/uiLang'
import XRayLegend from '../xray/XRayLegend'
import XRayText from '../xray/XRayText'

interface Props {
  from: 'user' | 'partner'
  partnerName: string
  /** undefined: thư mở đầu của nhân vật (không có tiêu đề) */
  subject?: string
  body: string
  /** thư của người chơi: soi từng câu (vị trí tính trên thân thư đã trim) */
  xray?: readonly XRayHighlight[]
  reasons?: string[]
  /** dòng nhỏ dưới thư: "Đã gửi" */
  status?: string
  /** nút "Thử câu khác" dưới thư của người chơi */
  action?: ReactNode
  isOpening?: boolean
}

/** Một bức thư trong phòng tập kênh email (v3.0 W3): người gửi, tiêu đề, thân thư giữ nguyên đoạn văn. */
export default function EmailCard({ from, partnerName, subject, body, xray, reasons, status, action, isOpening }: Props) {
  const dict = useDictionary()
  const t = dict.rehearsal.email
  const isUser = from === 'user'
  const subjectText = subject?.trim() || (isOpening ? t.opening : t.noSubject)
  const hasSubject = Boolean(subject?.trim())
  const text = body.trim()
  return (
    <li className="flex flex-col gap-2">
      <article
        data-sent={isUser || undefined}
        aria-label={isUser ? fill(t.yourLetter, { subject: subjectText }) : fill(t.theirLetter, { name: partnerName, subject: subjectText })}
        className={`flex scroll-mt-4 flex-col gap-2 rounded-card border-l-4 bg-card px-4 py-3 shadow-card motion-safe:animate-message-in ${
          isUser ? 'border-primary' : 'border-emotion-sulky'
        }`}
      >
        <p className="text-sm text-ink-muted">
          {isUser ? (
            <>
              <span className="font-semibold text-primary">{dict.common.you}</span> {fill(t.fromYou, { name: partnerName })}
            </>
          ) : (
            <>
              <span className="font-semibold text-ink">{partnerName}</span> {t.toYou}
            </>
          )}
        </p>
        <h3 data-content={hasSubject || undefined} className={`text-base break-words ${hasSubject ? 'font-bold text-ink' : 'font-semibold text-ink-muted italic'}`}>{subjectText}</h3>
        {isUser ? (
          <XRayText text={text} highlights={xray} className="text-base text-ink" />
        ) : (
          <p data-content className="text-base break-words whitespace-pre-wrap text-ink">{text}</p>
        )}
        {isUser && xray && xray.length > 0 && <XRayLegend />}
        {(status || action) && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-track pt-1">
            {status && <span className="px-1 text-sm text-ink-muted">{status}</span>}
            {action}
          </footer>
        )}
      </article>
      {reasons && reasons.length > 0 && (
        <ul aria-label={dict.common.reasonsLabel} className="flex flex-wrap gap-1.5">
          {reasons.map((r, i) => {
            const tone = reasonTone(r)
            return (
              <li key={i} data-tone={tone} className={`rounded-chip px-2.5 py-0.5 text-sm font-semibold ${REASON_CHIP[tone]}`}>
                {r}
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}
