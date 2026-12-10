import { useState } from 'react'
import type { Scenario } from '../shared/contract'
import ChatScreen, { type GameResult } from './components/ChatScreen'
import ScenarioPicker from './components/ScenarioPicker'

// 3 màn bằng useState, không router (CLAUDE.md). Màn 'result' sẽ thay bằng ResultScreen ở A4.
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

  const { scenario, result } = screen
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col items-center justify-center gap-4 px-4 py-6 text-center">
      <h1 className="text-3xl font-bold">
        {result.status === 'won'
          ? `${scenario.partnerName} đã tha thứ sau ${result.turnsUsed} lượt 💯`
          : 'Bạn đã bị block 🚫'}
      </h1>
      <p className="text-ink-muted">Điểm cuối: {result.score}/100</p>
      <button
        type="button"
        onClick={() => setScreen({ name: 'chat', scenario, round: screen.round + 1 })}
        className="min-h-11 rounded-chip bg-primary px-6 font-bold text-card"
      >
        Chơi lại
      </button>
      <button type="button" onClick={pick} className="min-h-11 rounded-chip px-6 font-semibold text-primary">
        Chọn kịch bản khác
      </button>
    </main>
  )
}

export default App
