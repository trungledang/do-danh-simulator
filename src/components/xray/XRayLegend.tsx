import { practiceText } from '../../i18n'
import { XRAY_STYLE } from '../../lib/xray'
import { useUiLang } from '../../lib/uiLang'

const MEANING = { red: 'dễ gây phật ý', yellow: 'câu rỗng', green: 'chạm lòng' } as const

/** Chú thích một dòng dưới văn bản đã soi: ký hiệu, tên màu và nghĩa, kèm cách xem chi tiết. */
export default function XRayLegend() {
  const uiLang = useUiLang()
  const dict = practiceText(uiLang)
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-muted">
      {(['red', 'yellow', 'green'] as const).map((tone) => (
        <span key={tone}>
          <span aria-hidden="true" className={`font-bold ${XRAY_STYLE[tone].text}`}>
            {XRAY_STYLE[tone].icon}
          </span>{' '}
          {dict.xrayTones[tone]}: {MEANING[tone]}
        </span>
      ))}
      <span>· Chạm vào câu để xem vì sao</span>
    </p>
  )
}
