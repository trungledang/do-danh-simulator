import { useState } from 'react'
import type { Scenario } from '../shared/contract'
import ScenarioPicker from './components/ScenarioPicker'

// 3 màn bằng useState, không router (CLAUDE.md). 'chat' và 'result' sẽ thay bằng ChatScreen/ResultScreen ở A3/A4.
type Screen = { name: 'pick' } | { name: 'chat'; scenario: Scenario } | { name: 'result'; scenario: Scenario }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'pick' })

  if (screen.name === 'pick') {
    return <ScenarioPicker onSelect={(scenario) => setScreen({ name: 'chat', scenario })} />
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-4 px-4 py-6">
      <button
        type="button"
        onClick={() => setScreen({ name: 'pick' })}
        className="min-h-11 self-start rounded-chip px-4 font-semibold text-primary"
      >
        ← Chọn kịch bản khác
      </button>
      <h1 className="text-xl font-bold">
        {screen.scenario.emoji} {screen.scenario.partnerName}
      </h1>
      <p className="text-ink-muted">Màn chat đang được làm (A3).</p>
    </main>
  )
}

export default App
