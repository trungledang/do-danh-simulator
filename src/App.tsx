import { useState } from 'react'
import type { Scenario } from '../shared/contract'
import ChatScreen, { type GameResult } from './components/ChatScreen'
import ResultScreen from './components/ResultScreen'
import ScenarioPicker from './components/ScenarioPicker'

// 3 màn bằng useState, không router (CLAUDE.md).
type Screen =
  | { name: 'pick' }
  | { name: 'chat'; scenario: Scenario; round: number }
  | { name: 'result'; scenario: Scenario; result: GameResult; round: number }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'pick' })
  const pick = () => setScreen({ name: 'pick' })

  if (screen.name === 'pick') {
    return <ScenarioPicker onSelect={(scenario) => setScreen({ name: 'chat', scenario, round: 0 })} />
  }

  if (screen.name === 'chat') {
    return (
      <ChatScreen
        key={screen.round}
        scenario={screen.scenario}
        onBack={pick}
        onFinish={(result) => setScreen({ ...screen, name: 'result', result })}
      />
    )
  }

  return (
    <ResultScreen
      scenario={screen.scenario}
      result={screen.result}
      onReplay={() => setScreen({ name: 'chat', scenario: screen.scenario, round: screen.round + 1 })}
      onPick={pick}
    />
  )
}

export default App
