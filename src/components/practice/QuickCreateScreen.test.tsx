// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DossierInput, RehearsalState } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { emptyDossier } from '../../lib/dossierForm'
import { createDossier, draftDossier, startRehearsal } from '../../lib/rehearsalApi'
import QuickCreateScreen from './QuickCreateScreen'

vi.mock('../../lib/rehearsalApi', () => ({ draftDossier: vi.fn(), startRehearsal: vi.fn(), createDossier: vi.fn() }))

const draft: DossierInput = { ...emptyDossier(), name: 'mẹ mình', age: 50, defaultReason: 'mình về muộn' }
const state = { token: 't', partnerName: 'mẹ mình', opening: 'Có gì thì nói đi.' } as RehearsalState

const setup = (isLoggedIn = false) => {
  const onStarted = vi.fn()
  render(<QuickCreateScreen isLoggedIn={isLoggedIn} onBack={() => {}} onStarted={onStarted} onSessionExpired={() => {}} />)
  return { onStarted }
}

const describeAndDraft = async () => {
  await userEvent.type(screen.getByLabelText('Bạn muốn tập nói chuyện với ai?'), 'mẹ mình, 50 tuổi, giận vì mình về muộn')
  await userEvent.click(screen.getByRole('button', { name: 'Tạo nhân vật' }))
  await screen.findByRole('region', { name: 'Nhân vật sẽ tập cùng' })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(draftDossier).mockResolvedValue({ draft, opening: 'Có gì thì nói đi.' })
  vi.mocked(startRehearsal).mockResolvedValue(state)
})

describe('QuickCreateScreen', () => {
  it('câu quá ngắn thì chưa tạo được', async () => {
    setup()
    await userEvent.type(screen.getByLabelText('Bạn muốn tập nói chuyện với ai?'), 'mẹ')
    expect(screen.getByRole('button', { name: 'Tạo nhân vật' })).toBeDisabled()
  })

  it('khách: tạo nháp, sửa câu mở đầu, "Bắt đầu tập" gửi character + opening; không có nút lưu', async () => {
    const { onStarted } = setup()
    await describeAndDraft()
    expect(draftDossier).toHaveBeenCalledWith({ text: 'mẹ mình, 50 tuổi, giận vì mình về muộn' })
    expect(screen.getByRole('heading', { name: 'mẹ mình' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Nhân vật sẽ tập cùng' })).toHaveTextContent('Đang giận vì: mình về muộn')
    expect(screen.queryByRole('button', { name: 'Lưu vào người quen' })).not.toBeInTheDocument()

    const opening = screen.getByLabelText('Câu mở đầu của mẹ mình')
    expect(opening).toHaveValue('Có gì thì nói đi.')
    await userEvent.clear(opening)
    await userEvent.type(opening, 'Giờ này mới về à?')
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu tập' }))
    expect(startRehearsal).toHaveBeenCalledWith({ character: draft, mode: 'ranked', channel: 'chat', opening: 'Giờ này mới về à?' })
    expect(onStarted).toHaveBeenCalledWith(state)
  })

  it('chọn kênh email: "Bắt đầu tập" gửi channel email', async () => {
    setup()
    await describeAndDraft()
    await userEvent.click(screen.getByText('Nói chuyện khó'))
    await userEvent.click(screen.getByText('Email / Tâm thư'))
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu tập' }))
    expect(startRehearsal).toHaveBeenCalledWith(expect.objectContaining({ character: draft, channel: 'email', goalType: 'difficult_talk' }))
  })

  it('sửa chi tiết trong Sheet thì nhân vật gửi đi có thay đổi', async () => {
    setup()
    await describeAndDraft()
    await userEvent.click(screen.getByRole('button', { name: 'Sửa chi tiết' }))
    const sheet = screen.getByRole('dialog', { name: 'Sửa nhân vật mẹ mình' })
    const name = within(sheet).getByLabelText('Tên hoặc cách bạn gọi')
    await userEvent.clear(name)
    await userEvent.type(name, 'Mẹ')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Xong' }))
    expect(screen.getByRole('heading', { name: 'Mẹ' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu tập' }))
    expect(vi.mocked(startRehearsal).mock.calls[0][0].character).toMatchObject({ name: 'Mẹ', age: 50 })
  })

  it('đã đăng nhập: lưu vào người quen', async () => {
    vi.mocked(createDossier).mockResolvedValue({ dossier: { ...draft, id: 'd1', hasSecretWish: false, createdAt: 1, updatedAt: 1 } })
    setup(true)
    await describeAndDraft()
    await userEvent.click(screen.getByRole('button', { name: 'Lưu vào người quen' }))
    expect(createDossier).toHaveBeenCalledWith(draft)
    expect(await screen.findByRole('status')).toHaveTextContent('Đã lưu mẹ mình')
    expect(screen.getByRole('button', { name: 'Đã lưu vào người quen' })).toBeDisabled()
  })

  it('hết lượt AI (429): báo câu của server, giữ câu đã gõ', async () => {
    vi.mocked(draftDossier).mockRejectedValue(new ApiRequestError(429, 'Hôm nay bạn đã tập hết lượt, mai quay lại nhé'))
    setup()
    await userEvent.type(screen.getByLabelText('Bạn muốn tập nói chuyện với ai?'), 'sếp mình, giận vì trễ hạn')
    await userEvent.click(screen.getByRole('button', { name: 'Tạo nhân vật' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('hết lượt')
    expect(screen.getByLabelText('Bạn muốn tập nói chuyện với ai?')).toHaveValue('sếp mình, giận vì trễ hạn')
  })
})
