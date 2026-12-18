import type { RehearsalMode } from '../../../shared/contract'
import { uiText } from '../../i18n'
import ChoiceGroup from '../settings/ChoiceGroup'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  value: RehearsalMode
  onChange: (mode: RehearsalMode) => void
}

/** Thử thách (có kiên nhẫn) hay Tự do (không giới hạn lượt), kèm một dòng giải thích. */
export default function ModePicker({ value, onChange }: Props) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const text = dict.practice
  return (
    <div className="flex flex-col gap-1">
      <ChoiceGroup
        label={dict.practiceUi.entry.mode}
        value={value}
        options={(['ranked', 'unlimited'] as const).map((m) => ({ value: m, label: text.modes[m].label }))}
        onChange={onChange}
      />
      <p className="text-sm text-ink-muted">{text.modes[value].hint}</p>
    </div>
  )
}
