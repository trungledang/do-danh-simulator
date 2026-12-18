// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalState, Scenario } from '../../shared/contract'
import { DEFAULT_SETTINGS } from '../../shared/settings'
import { getScenarios } from '../lib/api'
import { UiLangContext } from '../lib/uiLang'
import { expectNoVietnameseChrome, findVietnameseChrome } from '../test/vietnameseChrome'
import PracticeEntry from './practice/PracticeEntry'
import RehearsalScreen from './rehearsal/RehearsalScreen'
import ScenarioPicker from './ScenarioPicker'
import SettingsPanel from './settings/SettingsPanel'

vi.mock('../lib/api', () => ({ getScenarios: vi.fn() }))
vi.mock('../lib/rehearsalApi', () => ({ postRehearsalTurn: vi.fn(), forkRehearsal: vi.fn(), getRehearsalTree: vi.fn() }))
vi.mock('../lib/labApi', () => ({ getAutopsy: vi.fn(), createNote: vi.fn() }))

const inEnglish = (ui: ReactNode) => render(<UiLangContext value="en">{ui}</UiLangContext>)

const settingsPanel = (uiLang: 'vi' | 'en') => (
  <SettingsPanel
    settings={{ ...DEFAULT_SETTINGS, uiLang }}
    onChange={() => {}}
    onClose={() => {}}
    isGuest={false}
    isInGame={false}
    onReplayTutorial={() => {}}
    hasSaveError
    onPanicClear={() => {}}
  />
)

const scenario: Scenario = {
  id: 's1',
  title: 'Quên sinh nhật',
  emoji: '🎂',
  partnerName: 'Mẹ',
  persona: 'bí mật',
  situation: 'Mẹ giận vì bạn quên sinh nhật',
  opening: 'Hừ, về rồi đấy à',
}

const rehearsal: RehearsalState = {
  token: 't0',
  memory: [{ role: 'partner', text: 'Có gì thì nói đi.' }],
  scenarioId: 'custom',
  partnerName: 'Lan',
  avatar: '🌸',
  chatLang: 'vi',
  mode: 'ranked',
  goalType: 'apology',
  channel: 'chat',
  difficulty: 'medium',
  score: 30,
  emotion: 'angry',
  patience: 10,
  patienceMax: 12,
  turnIndex: 0,
  status: 'playing',
  isEphemeral: true,
}

beforeEach(() => {
  vi.mocked(getScenarios).mockReset()
})

describe('giao diện tiếng Anh (F67)', () => {
  it('đối chứng: cùng màn ở tiếng Việt thì bộ dò thấy chữ tiếng Việt (bộ dò không rỗng)', () => {
    const { container } = render(settingsPanel('vi'))
    expect(findVietnameseChrome(container)).toEqual(expect.arrayContaining(['Cài đặt', 'aria-label="Đóng cài đặt"']))
  })

  it('ScenarioPicker: chữ giao diện tiếng Anh, kịch bản tiếng Việt giữ nguyên', async () => {
    vi.mocked(getScenarios).mockResolvedValue([scenario])
    const { container } = inEnglish(<ScenarioPicker onSelect={() => {}} onSelectRehearsal={() => {}} chatLang="vi" onChatLangChange={() => {}} />)
    expect(await screen.findByText('Hừ, về rồi đấy à')).toBeInTheDocument()
    expect(screen.getByText('Quên sinh nhật')).toHaveAttribute('lang', 'vi')
    expectNoVietnameseChrome(container)
  })

  it('PracticeEntry: mọi hàng là tiếng Anh', () => {
    const { container } = inEnglish(
      <PracticeEntry
        isLoggedIn
        uiLang="en"
        onQuickCreate={() => {}}
        onImport={() => {}}
        onPeople={() => {}}
        onPresend={() => {}}
        onPlaybook={() => {}}
        onNotebook={() => {}}
        localHistory={{ count: 2, ttlHours: 24, onOpen: () => {} }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Practice with real people' })).toBeInTheDocument()
    expectNoVietnameseChrome(container)
  })

  it('SettingsPanel: tiêu đề, nhóm, lựa chọn đều tiếng Anh; tên ngôn ngữ viết bằng chính nó', () => {
    const { container } = inEnglish(settingsPanel('en'))
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Tiếng Việt' }).closest('[lang]')).toHaveAttribute('lang', 'vi')
    expectNoVietnameseChrome(container)
  })

  it('RehearsalScreen: khung tiếng Anh, lời nhân vật tiếng Việt giữ nguyên', () => {
    const { container } = inEnglish(
      <RehearsalScreen start={{ state: rehearsal, opening: 'Có gì thì nói đi.' }} onBack={() => {}} uiLang="en" pacing={{ seenMs: 0, typingMs: () => 0 }} />,
    )
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeInTheDocument()
    expect(screen.getByText('Có gì thì nói đi.')).toBeInTheDocument()
    expectNoVietnameseChrome(container)
  })
})
