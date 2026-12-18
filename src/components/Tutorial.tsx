import { fill } from '../i18n'
import { PRIMARY_BUTTON, TEXT_BUTTON } from '../lib/buttonStyles'
import { useDictionary } from '../lib/uiLang'

export type TutorialStep = 'score' | 'reasons' | 'hint'

interface Props {
  step: TutorialStep
  onStep: (step: TutorialStep) => void
  /** xem hết hoặc bỏ qua */
  onDone: () => void
}

const STEPS: TutorialStep[] = ['score', 'reasons', 'hint']

/** Hướng dẫn ván đầu. Không khoá màn hình: người chơi cứ nhắn luôn cũng được. */
export default function Tutorial({ step, onStep, onDone }: Props) {
  const t = useDictionary().game.tutorial
  const index = STEPS.indexOf(step)
  const { title, text } = { score: { title: t.scoreTitle, text: t.scoreText }, reasons: { title: t.reasonsTitle, text: t.reasonsText }, hint: { title: t.hintTitle, text: t.hintText } }[step]
  const next = STEPS[index + 1]
  return (
    <section
      aria-label={t.label}
      className="absolute inset-x-4 bottom-full mb-2 flex flex-col gap-3 rounded-card border-2 border-primary bg-card p-4 shadow-card"
    >
      <div aria-live="polite" className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-ink-muted">
          {fill(t.step, { index: index + 1, total: STEPS.length })}
        </p>
        <h2 className="text-base font-bold text-ink">{title}</h2>
        <p className="text-base text-ink-muted">{text}</p>
        {step === 'reasons' && (
          <p className="flex flex-wrap gap-1.5 pt-1 text-sm font-semibold">
            <span className="rounded-chip bg-emotion-happy-soft px-2.5 py-0.5 text-emotion-happy">{t.goodExample}</span>
            <span className="rounded-chip bg-emotion-furious-soft px-2.5 py-0.5 text-emotion-furious">{t.badExample}</span>
          </p>
        )}
      </div>
      <div className="flex items-center justify-between">
        {next ? (
          <button type="button" onClick={onDone} className={`-ml-2 ${TEXT_BUTTON}`}>
            {t.skip}
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => (next ? onStep(next) : onDone())} className={PRIMARY_BUTTON}>
          {next ? t.next : t.start}
        </button>
      </div>
    </section>
  )
}
