import { Fragment, useState } from 'react'
import type { XRayHighlight } from '../../../shared/contract'
import { practiceText, uiText } from '../../i18n'
import { segmentXRay, XRAY_STYLE } from '../../lib/xray'
import Sheet from '../Sheet'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  /** văn bản đã trim, đúng chuỗi mà vị trí trong `highlights` tính trên đó */
  text: string
  highlights?: readonly XRayHighlight[]
  className?: string
}

/**
 * Văn bản có các câu được soi (v3.0 W3): mỗi câu là một nút mở Sheet giải thích. Giữ xuống dòng và đoạn văn.
 * Không có mục nào thì là chữ thường.
 */
export default function XRayText({ text, highlights, className = '' }: Props) {
  const uiLang = useUiLang()
  const dict = practiceText(uiLang)
  const [selected, setSelected] = useState<XRayHighlight | null>(null)
  const segments = segmentXRay(text, highlights)

  return (
    <>
      <p data-content className={`whitespace-pre-wrap break-words ${className}`}>
        {segments.map((s, i) => {
          if (s.kind === 'plain') return <Fragment key={i}>{s.text}</Fragment>
          const { tone, kind } = s.highlight
          const style = XRAY_STYLE[tone]
          return (
            <button
              key={i}
              type="button"
              data-tone={tone}
              onClick={() => setSelected(s.highlight)}
              aria-label={`${dict.xrayTones[tone]}, ${dict.xrayKinds[kind].toLowerCase()}: ${s.text}`}
              // Nút nằm trong dòng chữ: đệm dọc cho vùng chạm cao 44px mà không làm giãn dòng; màu nằm ở span bên trong.
              className="inline cursor-pointer py-2.5 text-left whitespace-pre-wrap outline-primary focus-visible:outline-2"
            >
              <span className={`rounded-sm underline decoration-2 underline-offset-4 box-decoration-clone ${style.mark}`}>
                <span aria-hidden="true" className={`mr-0.5 font-bold ${style.text}`}>
                  {style.icon}
                </span>
                {s.text}
              </span>
            </button>
          )
        })}
      </p>
      {selected && <XRayDetail highlight={selected} sentence={text.slice(selected.start, selected.end)} onClose={() => setSelected(null)} />}
    </>
  )
}

function XRayDetail({ highlight, sentence, onClose }: { highlight: XRayHighlight; sentence: string; onClose: () => void }) {
  const uiLang = useUiLang()
  const dict = practiceText(uiLang)
  const t = uiText(uiLang)
  const text = t.rehearsal.xray
  const style = XRAY_STYLE[highlight.tone]
  return (
    <Sheet title={text.detailTitle} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <span className={`self-start rounded-chip px-3 py-1 text-sm font-semibold ${style.chip}`}>
          {style.icon} {dict.xrayTones[highlight.tone]} · {dict.xrayKinds[highlight.kind]}
        </span>
        <blockquote data-content className="rounded-card bg-card px-4 py-3 text-base whitespace-pre-wrap text-ink shadow-card">{sentence}</blockquote>
        {highlight.fix ? (
          <section aria-labelledby="xray-fix" className="flex flex-col gap-1 rounded-card bg-primary-soft px-4 py-3">
            <h3 id="xray-fix" className="text-base font-bold text-primary">
              {text.rewrite}
            </h3>
            <p data-content className="text-base text-ink">
              {highlight.fix}
            </p>
          </section>
        ) : (
          <p className="text-base text-ink-muted">
            {highlight.tone === 'green' ? text.keep : text.noFix}
          </p>
        )}
        <p className="text-sm text-ink-muted">{highlight.source === 'ai' ? text.fromAi : text.fromRules}</p>
      </div>
    </Sheet>
  )
}
