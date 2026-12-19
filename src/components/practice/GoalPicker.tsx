import type { RehearsalGoal } from '../../../shared/contract'
import { useDictionary } from '../../lib/uiLang'
import ChoiceGroup from '../settings/ChoiceGroup'

interface Props {
  value: RehearsalGoal
  onChange: (goal: RehearsalGoal) => void
}

const goals: RehearsalGoal[] = ['apology', 'difficult_talk']

export default function GoalPicker({ value, onChange }: Props) {
  const dict = useDictionary()
  return (
    <ChoiceGroup
      label={dict.practiceUi.presend.goal}
      value={value}
      options={goals.map((goal) => ({ value: goal, label: dict.lab.goals[goal] }))}
      onChange={onChange}
    />
  )
}
