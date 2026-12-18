import type { RehearsalChannel } from '../../../shared/contract'
import { uiText } from '../../i18n'
import ChoiceGroup from '../settings/ChoiceGroup'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  value: RehearsalChannel
  onChange: (channel: RehearsalChannel) => void
}

/** Tập bằng tin nhắn (mặc định) hay viết thư (v3.0 W3), kèm một dòng giải thích. */
export default function ChannelPicker({ value, onChange }: Props) {
  const uiLang = useUiLang()
  const dict = uiText(uiLang)
  const text = dict.practice
  return (
    <div className="flex flex-col gap-1">
      <ChoiceGroup
        label={dict.practiceUi.entry.channel}
        value={value}
        options={(['chat', 'email'] as const).map((c) => ({ value: c, label: text.channels[c].label }))}
        onChange={onChange}
      />
      <p className="text-sm text-ink-muted">{text.channels[value].hint}</p>
    </div>
  )
}
