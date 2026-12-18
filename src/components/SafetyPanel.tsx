import { useEffect, useRef } from 'react'
import type { SafetyNotice } from '../../shared/contract'

interface Props {
  notice: SafetyNotice
  /** Người chơi xác nhận ổn và muốn tập tiếp: đóng bảng, trả lại ô nhập */
  onContinue: () => void
}

// Bảng hỗ trợ khi người chơi nói tới khủng hoảng thật (v3.0 W1, F47). Dừng nhập vai, không chấm điểm.
// Chữ của thông báo do server dựng theo ngôn ngữ cuộc nhắn (shared/safety.ts). Không hứa bảo mật.
export default function SafetyPanel({ notice, onContinue }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus() // trình đọc màn hình đọc ngay, không bị lẫn trong luồng chat
  }, [])

  return (
    <section
      aria-labelledby="safety-title"
      className="mx-4 mb-2 flex flex-col gap-3 rounded-card bg-card px-4 py-4 shadow-card outline-2 outline-primary-soft"
    >
      <h2 id="safety-title" ref={headingRef} tabIndex={-1} className="text-xl font-bold text-ink outline-none">
        💛 {notice.title}
      </h2>
      <p className="text-base whitespace-pre-wrap text-ink">{notice.message}</p>
      <ul aria-label="Số điện thoại hỗ trợ" className="flex flex-col gap-2">
        {notice.hotlines.map((h) => (
          <li key={h.number}>
            <a
              href={`tel:${h.number.replace(/\s+/g, '')}`}
              className="flex min-h-11 items-center justify-between gap-3 rounded-input bg-primary-soft px-4 py-2 font-semibold text-primary hover:bg-primary-soft-hover"
            >
              <span>{h.label}</span>
              <span className="text-xl font-bold">{h.number}</span>
            </a>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onContinue}
        className="min-h-11 self-start rounded-input bg-surface-high px-5 font-semibold text-ink hover:bg-track"
      >
        Mình ổn, tập tiếp
      </button>
    </section>
  )
}
