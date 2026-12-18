// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Scenario } from '../../shared/contract'
import { getScenarios } from '../lib/api'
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

  it('kênh "Email / Tâm thư": bấm thẻ mở phòng tập viết thư thay cho ván chat', async () => {
    getScenariosMock.mockResolvedValue(three)
    const onSelect = vi.fn()
    const onSelectEmail = vi.fn()
    render(<ScenarioPicker onSelect={onSelect} onSelectEmail={onSelectEmail} />)
    expect(screen.getByRole('radio', { name: 'Tin nhắn' })).toBeChecked() // mặc định vẫn là tin nhắn
    await userEvent.click(screen.getByText('Email / Tâm thư'))
    await userEvent.click(screen.getByRole('radio', { name: 'Vừa' }))
    await userEvent.click(await screen.findByRole('button', { name: /kịch bản 2/i }))
    expect(onSelectEmail).toHaveBeenCalledWith(expect.objectContaining({ id: 's2', difficulty: 'medium' }))
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('không truyền onSelectEmail thì không có nút chọn kênh', async () => {
    getScenariosMock.mockResolvedValue(three)
    render(<ScenarioPicker onSelect={() => {}} />)
    await screen.findByRole('button', { name: /kịch bản 2/i })
    expect(screen.queryByRole('radio', { name: 'Email / Tâm thư' })).not.toBeInTheDocument()
  })

  it('chọn độ khó "Khó" thì kịch bản được chọn mang difficulty hard', async () => {
    getScenariosMock.mockResolvedValue(three)
    const onSelect = vi.fn()
    render(<ScenarioPicker onSelect={onSelect} />)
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
