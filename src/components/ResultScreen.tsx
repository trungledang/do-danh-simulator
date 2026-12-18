import { useState } from 'react'
import type { BadgeId, Scenario } from '../../shared/contract'
import { BADGES } from '../../shared/stats'
import { fill } from '../i18n'
import { badgeText } from '../lib/badges'
import { useDictionary, useUiLang } from '../lib/uiLang'
import { PRIMARY_BUTTON } from '../lib/buttonStyles'
import { guessedWish, resultShareText, titleForTurns, topReason } from '../lib/summary'

export interface ResultData {
  status: 'won' | 'lost'
  score: number
  turnsUsed: number
  lastReply: string
  /** chỉ có khi hết ván (#17) */
  secretWish?: string
  /** huy hiệu vừa đạt (đã đăng nhập) */
  newBadges?: BadgeId[]
  /** reasons của cả ván, để tổng kết */
  reasons: string[]
}

interface Props {
  scenario: Scenario
  result: ResultData
  onReplay: () => void
  onPick: () => void
  /** chỉ có với khách: mời tạo tài khoản */
  onRegister?: () => void
}

const CONFETTI = ['bg-emotion-happy', 'bg-primary', 'bg-emotion-angry', 'bg-emotion-softening', 'bg-emotion-sulky']

export default function ResultScreen({ scenario, result, onReplay, onPick, onRegister }: Props) {
  const uiLang = useUiLang()
  const dict = useDictionary()
  const t = dict.game.result
  const [copy, setCopy] = useState<'idle' | 'ok' | 'fail'>('idle')
  const won = result.status === 'won'
  const name = scenario.partnerName
  const highlight = topReason(result.reasons, won ? 'good' : 'bad')
  const newBadges = BADGES.filter((b) => result.newBadges?.includes(b.id))
  const guessed = guessedWish(result.reasons)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(
        resultShareText({ status: result.status, partnerName: name, turnsUsed: result.turnsUsed, score: result.score }, uiLang),
      )
      setCopy('ok')
    } catch {
      setCopy('fail')
    }
  }

  // Màu theo trạng thái: thắng nền sáng, thua nền tối (DESIGN.md)
  const c = won
    ? {
        main: 'bg-surface text-ink',
        muted: 'text-ink-muted',
        card: 'bg-card shadow-card',
        bubble: 'bg-card text-ink shadow-card',
        secondary: 'border-2 border-primary text-primary hover:bg-primary-soft',
        link: 'text-primary hover:bg-primary-soft',
      }
    : {
        main: 'bg-night text-night-ink',
        muted: 'text-night-muted',
        card: 'bg-night-card',
        bubble: 'bg-night-card text-night-muted',
        secondary: 'border-2 border-night-muted text-night-ink hover:bg-night-card',
        link: 'text-night-accent hover:bg-night-card',
      }

  return (
    <main className={`relative min-h-dvh overflow-hidden ${c.main}`}>
      {won && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden motion-safe:block">
          {Array.from({ length: 24 }, (_, i) => (
            <span
              key={i}
              className={`absolute top-0 size-2 rounded-sm opacity-0 animate-confetti ${CONFETTI[i % CONFETTI.length]}`}
              style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 120}ms` }}
            />
          ))}
        </div>
      )}

      <div className="relative mx-auto flex w-full max-w-[480px] flex-col items-center gap-5 px-4 py-8 text-center">
        <span aria-hidden="true" className="text-5xl">
          {won ? scenario.emoji : '🚫'}
        </span>

        {won && (
          <span className="rounded-chip bg-primary-soft px-4 py-1 text-base font-bold text-primary">
            {titleForTurns(result.turnsUsed, uiLang)}
          </span>
        )}

        <h1 className="text-3xl font-extrabold break-words">
          {fill(won ? t.wonTitle : t.lostTitle, { name, turns: result.turnsUsed })}
        </h1>
        {!won && <p className={c.muted}>{fill(t.finalScore, { score: result.score, turns: result.turnsUsed })}</p>}

        {newBadges.length > 0 && (
          <section aria-label={t.newBadges} className={`flex w-full flex-col gap-3 rounded-card p-4 text-left ${c.card}`}>
            <h2 className="text-base font-bold">{t.newBadges}</h2>
            <ul className="flex flex-col gap-2">
              {newBadges.map(({ id, emoji }) => (
                <li key={id} className="flex items-center gap-3">
                  <span aria-hidden="true" className="text-3xl">
                    {emoji}
                  </span>
                  <span>
                    <strong className="block text-base">{badgeText(id, uiLang).name}</strong>
                    <span className={`text-sm ${c.muted}`}>{badgeText(id, uiLang).howTo}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <figure className="flex w-full flex-col items-start gap-1">
          <figcaption className={`px-1 text-sm ${c.muted}`}>
            {scenario.emoji} {name}
          </figcaption>
          <blockquote data-content className={`max-w-[85%] rounded-bubble rounded-bl-bubble-tail px-4 py-3 text-left ${c.bubble}`}>
            {result.lastReply}
          </blockquote>
        </figure>

        {result.secretWish && (
          <section
            aria-label={fill(t.wishLabel, { name })}
            className={`flex w-full flex-col gap-2 rounded-card p-4 text-left ${c.card}`}
          >
            <p className="text-sm font-bold">
              💡 {fill(won ? t.wishWon : t.wishLost, { name })}
            </p>
            <p data-content className="text-base">
              {result.secretWish}
            </p>
            {won && (
              <span
                className={`self-start rounded-chip px-3 py-0.5 text-sm font-semibold ${
                  guessed ? 'bg-emotion-happy-soft text-emotion-happy' : 'bg-surface-high text-ink-muted'
                }`}
              >
                {guessed ? t.guessed : t.notGuessed}
              </span>
            )}
          </section>
        )}

        {highlight && (
          <p className={`w-full rounded-card p-4 text-left text-base ${c.card}`}>
            {won ? t.strength : t.weakness}
            <strong>
              {highlight.text} ×{highlight.count}
            </strong>
          </p>
        )}

        <div className="flex w-full flex-col gap-3 pt-2">
          <button
            type="button"
            onClick={onReplay}
            className={PRIMARY_BUTTON}
          >
            {t.replay}
          </button>
          <button type="button" onClick={onPick} className={`min-h-12 rounded-chip px-6 text-base font-bold transition-colors ${c.secondary}`}>
            {t.pickAnother}
          </button>
          <button type="button" onClick={handleCopy} className={`min-h-11 rounded-chip px-6 text-base font-semibold transition-colors ${c.link}`}>
            {t.copy}
          </button>
          <p aria-live="polite" className={`min-h-5 text-sm ${c.muted}`}>
            {copy === 'ok' && t.copied}
            {copy === 'fail' && t.copyFailed}
          </p>
        </div>

        {onRegister && (
          <p className={`w-full rounded-card p-4 text-base ${c.card}`}>
            {t.registerPitch}
            <button type="button" onClick={onRegister} className={`block min-h-11 w-full rounded-chip font-bold transition-colors ${c.link}`}>
              {dict.common.register}
            </button>
          </p>
        )}
      </div>
    </main>
  )
}
