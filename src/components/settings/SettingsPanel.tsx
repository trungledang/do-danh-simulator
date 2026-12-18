import { useEffect, useRef, type ReactNode } from 'react'
import type { GameSettings } from '../../../shared/contract'
import { DIFFICULTY } from '../../../shared/game'
import { DEFAULT_SETTINGS } from '../../../shared/settings'
import { practiceText, uiText } from '../../i18n'
import { ICON_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { canVibrate, playEffect } from '../../lib/feedback'
import { useUiLang } from '../../lib/uiLang'
import ChoiceGroup from './ChoiceGroup'
import Switch from './Switch'

interface Props {
  settings: GameSettings
  onChange: (settings: GameSettings) => void
  onClose: () => void
  isGuest: boolean
  /** đang ở giữa ván thì hướng dẫn hiện ngay, không thì chờ ván tới */
  isInGame: boolean
  onReplayTutorial: () => void
  /** đã đổi trên máy nhưng chưa lưu được lên tài khoản */
  hasSaveError?: boolean
  /** W4 (F65): Panic Clear. Bảng cài đặt đóng lại, App hỏi xác nhận một lần rồi xoá */
  onPanicClear: () => void
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="px-1 text-sm font-semibold text-ink-muted">{title}</h3>
      <div className="flex flex-col gap-4 rounded-card bg-card p-4 shadow-card">{children}</div>
    </section>
  )
}

/** Lớp phủ trượt lên từ dưới. Mở giữa ván không đụng tới ván. Đổi là áp dụng ngay, không có nút Lưu. */
export default function SettingsPanel({ settings, onChange, onClose, isGuest, isInGame, onReplayTutorial, hasSaveError, onPanicClear }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [])
  const set = (changed: Partial<GameSettings>) => onChange({ ...settings, ...changed })
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const text = dict.settings
  const modes = practiceText(uiLang).modes
  /** Nút chọn từ một bảng nhãn trong từ điển, theo đúng thứ tự `values` */
  const optionsOf = <T extends string | number>(values: readonly T[], labels: Record<T, string>) => values.map((value) => ({ value, label: labels[value] }))
  const close = () => ref.current?.close() // đóng kiểu này thì trình duyệt tự đưa focus về nút ⚙️

  return (
    <dialog
      ref={ref}
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()} // bấm ra ngoài khung
      className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-card bg-surface text-ink backdrop:bg-night/60 motion-safe:animate-sheet-in"
    >
      <div className="flex flex-col gap-5 px-4 pt-3 pb-6">
        <header className="flex items-center justify-between">
          <h2 id="settings-title" className="text-xl font-bold">
            Cài đặt
          </h2>
          <div className="flex items-center gap-1">
            {/* Panic Clear ở ngay đầu bảng, không phải cuộn: từ màn tập chỉ cần ⚙️ rồi nút này */}
            <button
              type="button"
              onClick={() => {
                close()
                onPanicClear()
              }}
              aria-label={dict.privacy.panicLabel}
              className="min-h-11 rounded-chip border-2 border-danger px-4 text-sm font-bold text-danger transition-colors hover:bg-emotion-furious-soft"
            >
              🧹 {dict.privacy.panicButton}
            </button>
            <button type="button" onClick={close} aria-label="Đóng cài đặt" className={ICON_BUTTON}>
              ✕
            </button>
          </div>
        </header>

        <Group title="Âm thanh">
          <Switch label="Âm thanh hiệu ứng" isOn={settings.isSoundOn} onChange={(isSoundOn) => set({ isSoundOn })} />
          <label className={`flex flex-col gap-2 text-base font-semibold ${settings.isSoundOn ? 'text-ink' : 'text-ink-muted'}`}>
            <span className="flex justify-between">
              Âm lượng <output className="text-primary">{settings.volume}%</output>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              aria-label="Âm lượng"
              value={settings.volume}
              disabled={!settings.isSoundOn}
              onChange={(e) => set({ volume: Number(e.target.value) })}
              onPointerUp={() => playEffect('gain')} // nghe thử ngay mức vừa chọn
              onKeyUp={() => playEffect('gain')}
              className="h-11 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40"
            />
          </label>
          {canVibrate() && (
            <Switch label="Rung" isOn={settings.isVibrationOn} onChange={(isVibrationOn) => set({ isVibrationOn })} />
          )}
        </Group>

        <Group title="Hiển thị">
          <ChoiceGroup
            label={text.theme.label}
            value={settings.theme}
            options={optionsOf(['light', 'dark', 'system'] as const, text.theme.options)}
            onChange={(theme) => set({ theme })}
          />
          <ChoiceGroup
            label={text.chatStyle.label}
            value={settings.chatStyle}
            options={optionsOf(['warm', 'zalo'] as const, text.chatStyle.options)}
            onChange={(chatStyle) => set({ chatStyle })}
          />
          <ChoiceGroup
            label={text.uiLang.label}
            hint={text.uiLang.hint}
            value={settings.uiLang}
            options={optionsOf(['vi', 'en'] as const, text.uiLang.options)}
            onChange={(next) => set({ uiLang: next })}
          />
          <ChoiceGroup
            label="Giảm chuyển động"
            value={settings.motion}
            options={[
              { value: 'system', label: 'Theo máy' },
              { value: 'reduced', label: 'Luôn giảm' },
            ]}
            onChange={(motion) => set({ motion })}
          />
          <ChoiceGroup
            label="Cỡ chữ"
            value={settings.textSize}
            options={[
              { value: 'normal', label: 'Vừa' },
              { value: 'large', label: 'Lớn' },
            ]}
            onChange={(textSize) => set({ textSize })}
          />
        </Group>

        <Group title="Lối chơi">
          <ChoiceGroup
            label="Độ khó mặc định"
            value={settings.difficulty}
            options={[
              { value: null, label: 'Theo nhân vật' },
              { value: 'easy', label: DIFFICULTY.easy.label },
              { value: 'medium', label: DIFFICULTY.medium.label },
              { value: 'hard', label: DIFFICULTY.hard.label },
            ]}
            onChange={(difficulty) => set({ difficulty })}
          />
          <ChoiceGroup
            label="Nhịp trả lời"
            value={settings.replyPace}
            options={[
              { value: 'natural', label: 'Như người thật' },
              { value: 'fast', label: 'Nhanh' },
            ]}
            onChange={(replyPace) => set({ replyPace })}
          />
          <button
            type="button"
            onClick={() => {
              onReplayTutorial()
              close()
            }}
            className={`-ml-4 self-start ${TEXT_BUTTON}`}
          >
            {isInGame ? 'Xem lại hướng dẫn' : 'Xem lại hướng dẫn ở ván tới'}
          </button>
        </Group>

        <Group title={text.practiceGroup}>
          <ChoiceGroup
            label={text.defaultMode}
            value={settings.defaultMode}
            options={(['ranked', 'unlimited'] as const).map((m) => ({ value: m, label: modes[m].label }))}
            onChange={(defaultMode) => set({ defaultMode })}
          />
          <ChoiceGroup
            label={text.localTtl.label}
            hint={text.localTtl.hint}
            value={settings.localTtlHours}
            options={optionsOf([1, 24, 168] as const, text.localTtl.options)}
            onChange={(localTtlHours) => set({ localTtlHours })}
          />
        </Group>

        <footer className="flex flex-col items-center gap-1 text-center">
          <button type="button" onClick={() => onChange(DEFAULT_SETTINGS)} className={TEXT_BUTTON}>
            Đặt lại mặc định
          </button>
          <p role="status" className="text-sm text-ink-muted">
            {isGuest
              ? 'Đang lưu trên máy này. Đăng nhập để dùng ở máy khác.'
              : hasSaveError
                ? 'Đã đổi trên máy này, chưa lưu được lên tài khoản. Kiểm tra mạng rồi đổi lại lần nữa nhé.'
                : 'Đang lưu vào tài khoản của bạn.'}
          </p>
        </footer>
      </div>
    </dialog>
  )
}
