import type { RehearsalChannel } from '../../../shared/contract'
import { practiceText } from '../../i18n'
import ChoiceGroup from '../settings/ChoiceGroup'

interface Props {
  value: RehearsalChannel
  onChange: (channel: RehearsalChannel) => void
}

/** Tập bằng tin nhắn (mặc định) hay viết thư (v3.0 W3), kèm một dòng giải thích. */
export default function ChannelPicker({ value, onChange }: Props) {
  const text = practiceText()
  return (
    <div className="flex flex-col gap-1">
      <ChoiceGroup
        label="Kênh"
        value={value}
        options={(['chat', 'email'] as const).map((c) => ({ value: c, label: text.channels[c].label }))}
        onChange={onChange}
      />
      <p className="text-sm text-ink-muted">{text.channels[value].hint}</p>
    </div>
  )
}
