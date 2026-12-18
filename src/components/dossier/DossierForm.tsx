import { useId, useState } from 'react'
import { DOSSIER_LIMITS, type CommStyle, type DossierInput, type DossierLang, type RehearsalDifficulty } from '../../../shared/contract'
import { practiceText } from '../../i18n'
import { TEXT_BUTTON } from '../../lib/buttonStyles'
import ChoiceGroup from '../settings/ChoiceGroup'
import Switch from '../settings/Switch'
import CountedField from './CountedField'
import ListField from './ListField'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  value: DossierInput
  onChange: (value: DossierInput) => void
  /** hồ sơ đã lưu có điều thầm mong đang ẩn (server trả secretWish: null, hasSecretWish: true) */
  hasHiddenWish?: boolean
  errors?: { name?: string; age?: string }
}

const COMM_STYLES: CommStyle[] = ['analyst', 'accommodator', 'assertive', 'mixed']
const DIFFICULTIES: RehearsalDifficulty[] = ['easy', 'medium', 'hard', 'boss']
const LANGS: DossierLang[] = ['vi', 'en', 'mixed']
const AVATAR_IDEAS = ['🙂', '👩', '👨', '👵', '👴', '🧑‍💼', '💑', '🐱']

/** Đủ các trường của DossierInput, giới hạn theo DOSSIER_LIMITS. Dùng chung cho tạo, sửa và xem lại bản nháp. */
export default function DossierForm({ value, onChange, hasHiddenWish = false, errors = {} }: Props) {
  const uiLang = useUiLang()
  const text = practiceText(uiLang)
  const ageId = useId()
  const [isClearingWish, setIsClearingWish] = useState(false)
  const set = <K extends keyof DossierInput>(key: K, v: DossierInput[K]) => onChange({ ...value, [key]: v })
  const isKeepingHiddenWish = hasHiddenWish && value.secretWish === null

  return (
    <div className="flex flex-col gap-5">
      <CountedField
        label="Tên hoặc cách bạn gọi"
        value={value.name}
        onChange={(v) => set('name', v)}
        maxLength={DOSSIER_LIMITS.name}
        placeholder="Mẹ, anh Tuấn, Lan…"
        error={errors.name}
        isRequired
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-base font-semibold text-ink">Biểu tượng</legend>
        <div className="flex flex-wrap gap-1">
          {AVATAR_IDEAS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={value.avatar === emoji}
              aria-label={`Chọn biểu tượng ${emoji}`}
              onClick={() => set('avatar', emoji)}
              className={`grid size-11 place-items-center rounded-chip text-xl transition-colors ${
                value.avatar === emoji ? 'bg-primary-soft ring-2 ring-primary' : 'hover:bg-surface-high'
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
        <CountedField label="Hoặc gõ một emoji khác" value={value.avatar ?? ''} onChange={(v) => set('avatar', v)} maxLength={DOSSIER_LIMITS.avatar} />
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ageId} className="text-base font-semibold text-ink">
            Tuổi
          </label>
          <input
            id={ageId}
            type="number"
            inputMode="numeric"
            min={1}
            max={DOSSIER_LIMITS.maxAge}
            value={value.age ?? ''}
            onChange={(e) => set('age', e.target.value === '' ? null : Number(e.target.value))}
            aria-invalid={errors.age ? true : undefined}
            aria-describedby={errors.age ? `${ageId}-error` : undefined}
            className={`min-h-12 w-full rounded-input border-2 bg-card px-4 text-base text-ink outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary-soft ${
              errors.age ? 'border-danger' : 'border-field'
            }`}
          />
          {errors.age && (
            <p id={`${ageId}-error`} className="text-sm font-semibold text-danger">
              ⚠️ {errors.age}
            </p>
          )}
        </div>
        <CountedField label="Giới tính" value={value.gender ?? ''} onChange={(v) => set('gender', v)} maxLength={DOSSIER_LIMITS.gender} placeholder="nữ, nam…" />
      </div>

      <CountedField
        label="Vai trò hoặc nghề"
        value={value.roleOrJob ?? ''}
        onChange={(v) => set('roleOrJob', v)}
        maxLength={DOSSIER_LIMITS.roleOrJob}
        placeholder="mẹ mình, sếp trực tiếp, bạn thân…"
      />

      <ListField label="Người này thích" items={value.likes} onChange={(v) => set('likes', v)} placeholder="được hỏi han, đúng giờ…" />
      <ListField label="Người này không thích" items={value.dislikes} onChange={(v) => set('dislikes', v)} placeholder="bị cắt ngang, viện cớ…" />

      <div className="flex flex-col gap-1">
        <ChoiceGroup
          label="Cách người này nói chuyện"
          value={value.commStyle}
          options={COMM_STYLES.map((c) => ({ value: c, label: text.commStyles[c].label }))}
          onChange={(v) => set('commStyle', v)}
        />
        <p className="text-sm text-ink-muted">{text.commStyles[value.commStyle].hint}</p>
      </div>

      <CountedField
        label="Thường giận vì chuyện gì"
        value={value.defaultReason ?? ''}
        onChange={(v) => set('defaultReason', v)}
        maxLength={DOSSIER_LIMITS.defaultReason}
        isMultiline
        placeholder="mình về muộn mà không báo…"
      />
      <CountedField
        label="Mô tả thêm"
        value={value.description ?? ''}
        onChange={(v) => set('description', v)}
        maxLength={DOSSIER_LIMITS.description}
        isMultiline
        placeholder="Tính cách, cách xưng hô, chuyện cũ hay nhắc lại…"
      />

      <ChoiceGroup
        label="Độ khó để làm lành"
        value={value.reasonDifficulty}
        options={DIFFICULTIES.map((d) => ({ value: d, label: text.difficulties[d] }))}
        onChange={(v) => set('reasonDifficulty', v)}
      />

      <div className="flex flex-col gap-2 rounded-card bg-surface-low p-4">
        {isKeepingHiddenWish && !isClearingWish && (
          <p className="text-base font-semibold text-ink">🔒 Đã có điều thầm mong (đang ẩn)</p>
        )}
        {isClearingWish && value.secretWish === '' && (
          <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
            Sẽ xoá điều thầm mong khi lưu.
            <button
              type="button"
              className={TEXT_BUTTON}
              onClick={() => {
                setIsClearingWish(false)
                set('secretWish', null)
              }}
            >
              Hoàn tác
            </button>
          </p>
        )}
        <CountedField
          label={hasHiddenWish ? 'Viết điều thầm mong mới' : 'Điều người này thầm mong'}
          value={value.secretWish ?? ''}
          onChange={(v) => {
            setIsClearingWish(false)
            set('secretWish', v === '' && hasHiddenWish ? null : v)
          }}
          maxLength={DOSSIER_LIMITS.secretWish}
          isMultiline
          hint={hasHiddenWish ? 'Để trống thì giữ nguyên điều cũ.' : 'Điều người ta mong mà không nói ra. Chạm đúng thì được cộng thêm.'}
          placeholder="muốn được hỏi han trước khi giải thích…"
        />
        {isKeepingHiddenWish && !isClearingWish && (
          <button
            type="button"
            className={`${TEXT_BUTTON} self-start`}
            onClick={() => {
              setIsClearingWish(true)
              set('secretWish', '')
            }}
          >
            Xoá điều thầm mong
          </button>
        )}
        <Switch label="Ẩn điều thầm mong" isOn={value.hideSecretWish} onChange={(v) => set('hideSecretWish', v)} />
        <p className="text-sm text-ink-muted">Bật để tự đoán khi tập, hết phiên mới lộ ra.</p>
      </div>

      <ChoiceGroup
        label="Ngôn ngữ khi nhắn"
        value={value.chatLang}
        options={LANGS.map((l) => ({ value: l, label: text.dossierLangs[l] }))}
        onChange={(v) => set('chatLang', v)}
      />
    </div>
  )
}
