// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import type { ChatLang, RehearsalChannel, Scenario } from '../../shared/contract'
import { getScenarios } from '../lib/api'
import { UiLangContext } from '../lib/uiLang'
import ScenarioPicker from './ScenarioPicker'

vi.mock('../lib/api', () => ({ getScenarios: vi.fn() }))
const getScenariosMock = vi.mocked(getScenarios)

const mk = (i: number): Scenario => ({
  id: `s${i}`,
  title: `Kịch bản ${i}`,
  emoji: '🙂',
  partnerName: `Nhân vật ${i}`,
  persona: 'bí mật',
  situation: `Bối cảnh ${i}`,
  opening: `Hừ, về rồi đấy à ${i}`,
})
const three = [mk(1), mk(2), mk(3)]

beforeEach(() => {
  getScenariosMock.mockReset()
})

/** R3 (F76): độ khó, ngôn ngữ, kênh và ván cổ điển nằm trong nút "Tuỳ chọn", mặc định gập. Đang mở thì thôi. */
async function openOptions() {
  const button = await screen.findByRole('button', { name: /^(tuỳ chọn|options) /i })
  if (button.getAttribute('aria-expanded') === 'false') await userEvent.click(button)
}

describe('ScenarioPicker', () => {
  it('đang tải: hiện trạng thái loading', () => {
    getScenariosMock.mockReturnValue(new Promise(() => {}))
    render(<ScenarioPicker onSelect={() => {}} />)
    expect(screen.getByRole('status', { name: /đang tải/i })).toBeInTheDocument()
  })

  it('có dữ liệu: hiện 3 thẻ, mỗi thẻ là một nút', async () => {
    getScenariosMock.mockResolvedValue(three)
    render(<ScenarioPicker onSelect={() => {}} />)
    expect(screen.getByRole('heading', { name: /dỗ dành simulator/i })).toBeInTheDocument()
    expect(await screen.findAllByRole('button', { name: /kịch bản \d/i })).toHaveLength(3)
    // issue #3: câu opening làm "tin nhắn chưa đọc", situation chuyển sang màn chat
    expect(screen.getByText('Hừ, về rồi đấy à 2')).toBeInTheDocument()
    expect(screen.getAllByText(/chưa đọc/i)).toHaveLength(3)
    expect(screen.queryByText('Bối cảnh 2')).not.toBeInTheDocument()
    expect(screen.queryByText('bí mật')).not.toBeInTheDocument()
  })

  it('bấm thẻ gọi onSelect(scenario)', async () => {
    getScenariosMock.mockResolvedValue(three)
    const onSelect = vi.fn()
    render(<ScenarioPicker onSelect={onSelect} />)
    await userEvent.click(await screen.findByRole('button', { name: /kịch bản 2/i }))
    expect(onSelect).toHaveBeenCalledWith({ ...three[1], difficulty: three[1].difficulty ?? 'medium' })
  })

  it('kênh "Email": bấm thẻ mở phòng tập viết thư thay cho ván chat', async () => {
    getScenariosMock.mockResolvedValue(three)
    const onSelect = vi.fn()
    const onSelectRehearsal = vi.fn()
    render(<ScenarioPicker onSelect={onSelect} onSelectRehearsal={onSelectRehearsal} />)
    await openOptions()
    expect(screen.getByRole('radio', { name: 'Tin nhắn' })).toBeChecked() // mặc định vẫn là tin nhắn
    await userEvent.click(screen.getByText('Email'))
    await userEvent.click(screen.getByRole('radio', { name: 'Vừa' }))
    await userEvent.click(await screen.findByRole('button', { name: /kịch bản 2/i }))
    expect(onSelectRehearsal).toHaveBeenCalledWith(expect.objectContaining({ id: 's2', difficulty: 'medium' }), 'email')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('không truyền onSelectRehearsal thì không có nút chọn kênh', async () => {
    getScenariosMock.mockResolvedValue(three)
    render(<ScenarioPicker onSelect={() => {}} />)
    await screen.findByRole('button', { name: /kịch bản 2/i })
    await openOptions()
    expect(screen.queryByRole('radio', { name: 'Email' })).not.toBeInTheDocument()
  })

  it('chọn độ khó "Khó" thì kịch bản được chọn mang difficulty hard', async () => {
    getScenariosMock.mockResolvedValue(three)
    const onSelect = vi.fn()
    render(<ScenarioPicker onSelect={onSelect} />)
    await openOptions()
    await userEvent.click(screen.getByRole('radio', { name: 'Khó' }))
    expect(screen.getByRole('radio', { name: 'Khó' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(await screen.findByRole('button', { name: /kịch bản 2/i }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 's2', difficulty: 'hard' }))
  })

  it('lỗi: hiện thông báo và nút Thử lại gọi lại API', async () => {
    getScenariosMock.mockRejectedValueOnce(new Error('Mất kết nối')).mockResolvedValueOnce(three)
    render(<ScenarioPicker onSelect={() => {}} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Mất kết nối')
    await userEvent.click(screen.getByRole('button', { name: /thử lại/i }))
    expect(await screen.findAllByRole('button', { name: /kịch bản \d/i })).toHaveLength(3)
    expect(getScenariosMock).toHaveBeenCalledTimes(2)
  })

  it('rỗng: hiện thông báo không có kịch bản', async () => {
    getScenariosMock.mockResolvedValue([])
    render(<ScenarioPicker onSelect={() => {}} />)
    expect(await screen.findByText(/chưa có kịch bản/i)).toBeInTheDocument()
  })
})

describe('ScenarioPicker: ngôn ngữ cuộc nhắn (W5, F40)', () => {
  const enOne: Scenario = { ...mk(1), title: 'Scenario 1', partnerName: 'Maya', opening: 'Oh, so you remembered I exist?', chatLang: 'en' }
  const group = () => within(screen.getByRole('group', { name: /ngôn ngữ cuộc nhắn|conversation language/i }))

  /** App giữ lựa chọn; ở đây một wrapper nhỏ đóng vai App. */
  function Controlled(props: { initial?: ChatLang; onSelect?: (s: Scenario) => void; onSelectRehearsal?: (s: Scenario, c: RehearsalChannel) => void }) {
    const [lang, setLang] = useState<ChatLang | undefined>(props.initial)
    return (
      <ScenarioPicker
        onSelect={props.onSelect ?? (() => {})}
        onSelectRehearsal={props.onSelectRehearsal ?? (() => {})}
        chatLang={lang}
        onChatLangChange={setLang}
      />
    )
  }

  beforeEach(() => {
    getScenariosMock.mockImplementation(async (lang) => (lang === 'en' ? [enOne] : three))
  })

  it('mặc định theo ngôn ngữ giao diện: giao diện tiếng Việt chọn sẵn "Tiếng Việt" và tải danh sách tiếng Việt', async () => {
    render(<Controlled />)
    expect(await screen.findAllByRole('button', { name: /kịch bản \d/i })).toHaveLength(3)
    await openOptions()
    expect(group().getByRole('radio', { name: 'Tiếng Việt' })).toBeChecked()
    expect(getScenariosMock).toHaveBeenCalledWith('vi')
    expect(screen.getByText('Nhân vật nhắn với bạn bằng tiếng Việt.')).toBeInTheDocument()
  })

  it('mặc định theo ngôn ngữ giao diện: giao diện tiếng Anh chọn sẵn "English" và tải danh sách tiếng Anh', async () => {
    render(
      <UiLangContext value="en">
        <Controlled />
      </UiLangContext>,
    )
    expect(await screen.findByRole('button', { name: /scenario 1/i })).toBeInTheDocument()
    await openOptions()
    expect(group().getByRole('radio', { name: 'English' })).toBeChecked()
    expect(getScenariosMock).toHaveBeenCalledWith('en')
    expect(getScenariosMock).not.toHaveBeenCalledWith('vi')
  })

  it('chọn "Tiếng Anh": tải lại danh sách tiếng Anh, tên và câu mở đầu gắn lang="en", có dòng báo mở trong phòng tập', async () => {
    render(<Controlled />)
    await screen.findAllByRole('button', { name: /kịch bản \d/i })
    await openOptions()
    await userEvent.click(group().getByRole('radio', { name: 'Tiếng Anh' }))
    expect(getScenariosMock).toHaveBeenLastCalledWith('en')
    expect(await screen.findByText('Scenario 1')).toHaveAttribute('lang', 'en')
    expect(screen.queryByRole('button', { name: /kịch bản 2/i })).not.toBeInTheDocument()
    expect(screen.getByText(/kịch bản tiếng Anh mở trong phòng tập/i)).toBeInTheDocument()
  })

  it('đang tải danh sách ngôn ngữ mới: danh sách cũ biến mất ngay, không bấm nhầm được', async () => {
    render(<Controlled />)
    await screen.findAllByRole('button', { name: /kịch bản \d/i })
    getScenariosMock.mockImplementation(() => new Promise(() => {}))
    await openOptions()
    await userEvent.click(group().getByRole('radio', { name: 'Tiếng Anh' }))
    expect(screen.getByRole('status', { name: /đang tải/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /kịch bản \d/i })).not.toBeInTheDocument()
  })

  it('kịch bản tiếng Anh ở kênh tin nhắn mở phòng tập (onSelectRehearsal, "chat"), không vào ván 10 lượt', async () => {
    const onSelect = vi.fn()
    const onSelectRehearsal = vi.fn()
    render(<Controlled initial="en" onSelect={onSelect} onSelectRehearsal={onSelectRehearsal} />)
    await openOptions()
    await userEvent.click(screen.getByRole('radio', { name: 'Khó' }))
    await userEvent.click(await screen.findByRole('button', { name: /scenario 1/i }))
    expect(onSelectRehearsal).toHaveBeenCalledWith({ ...enOne, difficulty: 'hard' }, 'chat')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('kịch bản tiếng Anh ở kênh thư: onSelectRehearsal với "email"', async () => {
    const onSelectRehearsal = vi.fn()
    render(<Controlled initial="en" onSelectRehearsal={onSelectRehearsal} />)
    await openOptions()
    await userEvent.click(screen.getByText('Email'))
    await userEvent.click(await screen.findByRole('button', { name: /scenario 1/i }))
    expect(onSelectRehearsal).toHaveBeenCalledWith(expect.objectContaining({ id: 's1', chatLang: 'en' }), 'email')
  })

  it('dùng được bằng bàn phím: đứng ở nút chọn, phím mũi tên đổi sang "Tiếng Anh"', async () => {
    render(<Controlled />)
    await screen.findAllByRole('button', { name: /kịch bản \d/i })
    await openOptions()
    const vietnamese = group().getByRole('radio', { name: 'Tiếng Việt' })
    vietnamese.focus()
    expect(vietnamese).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await openOptions()
    expect(group().getByRole('radio', { name: 'Tiếng Anh' })).toBeChecked()
    expect(getScenariosMock).toHaveBeenLastCalledWith('en')
  })

  it('nút chọn ngôn ngữ cao ít nhất 44px (min-h-11) như mọi nút chọn khác', async () => {
    render(<Controlled />)
    await screen.findAllByRole('button', { name: /kịch bản \d/i })
    await openOptions()
    expect(group().getByText('Tiếng Anh')).toHaveClass('min-h-11')
  })

  it('không có onChatLangChange thì không có nút chọn ngôn ngữ cuộc nhắn (danh sách theo giao diện)', async () => {
    render(<ScenarioPicker onSelect={() => {}} onSelectRehearsal={() => {}} />)
    await screen.findAllByRole('button', { name: /kịch bản \d/i })
    await openOptions()
    expect(screen.queryByRole('group', { name: /ngôn ngữ cuộc nhắn/i })).not.toBeInTheDocument()
    expect(getScenariosMock).toHaveBeenCalledWith('vi')
  })

  it('không có onSelectRehearsal (không mở được phòng tập): kịch bản tiếng Anh vẫn đi onSelect', async () => {
    const onSelect = vi.fn()
    render(<ScenarioPicker onSelect={onSelect} chatLang="en" onChatLangChange={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: /scenario 1/i }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 's1', chatLang: 'en' }))
    await openOptions()
    expect(screen.queryByRole('group', { name: /ngôn ngữ cuộc nhắn/i })).not.toBeInTheDocument()
  })
})

it('mặc định VI vào phòng tập, chỉ mở ván cũ khi chọn 10 lượt', async () => {
  getScenariosMock.mockResolvedValue(three)
  const onSelect = vi.fn()
  const onSelectRehearsal = vi.fn()
  render(<ScenarioPicker onSelect={onSelect} onSelectRehearsal={onSelectRehearsal} />)
  const card = await screen.findByRole('button', { name: /kịch bản 2/i })
  await userEvent.click(card)
  expect(onSelectRehearsal).toHaveBeenCalledWith(expect.objectContaining({ id: 's2' }), 'chat')
  expect(onSelect).not.toHaveBeenCalled()
  await openOptions()
  await userEvent.click(screen.getByRole('checkbox', { name: /10 lượt/i }))
  await userEvent.click(card)
  expect(onSelect).toHaveBeenCalledOnce()
})

it('R3 (F76): người mới thấy nhân vật trước, công cụ sau; tuỳ chọn gập lại nhưng vẫn nói đang chọn gì', async () => {
  getScenariosMock.mockResolvedValue(three)
  render(<ScenarioPicker onSelect={() => {}} onSelectRehearsal={() => {}} onChatLangChange={() => {}} practiceSection={<p>công cụ tập</p>} />)
  const card = await screen.findByRole('button', { name: /kịch bản 1/i })
  expect(card.compareDocumentPosition(screen.getByText('công cụ tập'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  const options = screen.getByRole('button', { name: /^tuỳ chọn /i })
  expect(options).toHaveAttribute('aria-expanded', 'false')
  expect(options).toHaveTextContent('Theo nhân vật · Tin nhắn')
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()

  await userEvent.click(options)
  await userEvent.click(screen.getByRole('radio', { name: 'Khó' }))
  await userEvent.click(screen.getByRole('checkbox', { name: /10 lượt/i }))
  await userEvent.click(options)
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  expect(options).toHaveTextContent('Khó · Tin nhắn · Ván cổ điển · 10 lượt')

  // cuộc nhắn khác ngôn ngữ giao diện thì phải nói ra
  cleanup()
  render(<ScenarioPicker onSelect={() => {}} onSelectRehearsal={() => {}} chatLang="en" onChatLangChange={() => {}} />)
  expect(await screen.findByRole('button', { name: /^tuỳ chọn /i })).toHaveTextContent('Theo nhân vật · Tiếng Anh · Tin nhắn')
})
