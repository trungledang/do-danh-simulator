import { PRIMARY_BUTTON, TEXT_BUTTON } from '../lib/buttonStyles'

export type TutorialStep = 'score' | 'reasons' | 'hint'

interface Props {
  step: TutorialStep
  onStep: (step: TutorialStep) => void
  /** xem hết hoặc bỏ qua */
  onDone: () => void
}

const STEPS: { step: TutorialStep; title: string; text: string }[] = [
  { step: 'score', title: 'Đưa thanh điểm lên 100', text: 'Bạn có 10 lượt nhắn. Về 0 điểm là bị block.' },
  { step: 'reasons', title: 'Xem vì sao được hay mất điểm', text: 'Sau mỗi câu trả lời có các nhãn như thế này:' },
  { step: 'hint', title: 'Bí thì hỏi Quân sư', text: 'Bấm 💡 để xin một câu gợi ý. Hỏi không tốn lượt.' },
]

/** Hướng dẫn ván đầu. Không khoá màn hình: người chơi cứ nhắn luôn cũng được. */
export default function Tutorial({ step, onStep, onDone }: Props) {
  const index = STEPS.findIndex((s) => s.step === step)
  const { title, text } = STEPS[index]
  const next = STEPS[index + 1]
  return (
    <section
      aria-label="Hướng dẫn"
      className="absolute inset-x-4 bottom-full mb-2 flex flex-col gap-3 rounded-card border-2 border-primary bg-card p-4 shadow-card"
    >
      <div aria-live="polite" className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-ink-muted">
          Bước {index + 1}/{STEPS.length}
        </p>
        <h2 className="text-base font-bold text-ink">{title}</h2>
        <p className="text-base text-ink-muted">{text}</p>
        {step === 'reasons' && (
          <p className="flex flex-wrap gap-1.5 pt-1 text-sm font-semibold">
            <span className="rounded-chip bg-emotion-happy-soft px-2.5 py-0.5 text-emotion-happy">✓ Điều làm đúng</span>
            <span className="rounded-chip bg-emotion-furious-soft px-2.5 py-0.5 text-emotion-furious">✗ Điều làm sai</span>
          </p>
        )}
      </div>
      <div className="flex items-center justify-between">
        {next ? (
          <button type="button" onClick={onDone} className={`-ml-2 ${TEXT_BUTTON}`}>
            Bỏ qua
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => (next ? onStep(next.step) : onDone())} className={PRIMARY_BUTTON}>
          {next ? 'Tiếp theo' : 'Bắt đầu dỗ'}
        </button>
      </div>
    </section>
  )
}
