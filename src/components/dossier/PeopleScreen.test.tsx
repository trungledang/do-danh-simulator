// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DOSSIER_LIMITS, type Dossier, type RehearsalState } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { emptyDossier } from '../../lib/dossierForm'
import { createDossier, deleteDossier, listDossiers, startRehearsal, updateDossier } from '../../lib/rehearsalApi'
import PeopleScreen from './PeopleScreen'

vi.mock('../../lib/rehearsalApi', () => ({
  listDossiers: vi.fn(),
  createDossier: vi.fn(),
  updateDossier: vi.fn(),
  deleteDossier: vi.fn(),
  startRehearsal: vi.fn(),
}))

const lan: Dossier = {
  ...emptyDossier(),
  id: 'd1',
  name: 'Lan',
  avatar: '🌸',
  age: 24,
  roleOrJob: 'người yêu',
  likes: ['trà sữa'],
  defaultReason: 'mình trả lời tin nhắn quá muộn',
  hasSecretWish: true,
  secretWish: null,
  hideSecretWish: true,
  createdAt: 1,
  updatedAt: 1,
}

const started: RehearsalState = {
  sessionId: 's1',
  scenarioId: 'dossier',
  dossierId: 'd1',
  partnerName: 'Lan',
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
  isEphemeral: false,
  opening: 'Có gì thì nói đi.',
}

const setup = () => {
  const onStarted = vi.fn()
  const onSessionExpired = vi.fn()
  render(<PeopleScreen onBack={() => {}} onStarted={onStarted} onSessionExpired={onSessionExpired} />)
  return { onStarted, onSessionExpired }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listDossiers).mockResolvedValue({ dossiers: [lan] })
})

describe('PeopleScreen', () => {
  it('liệt kê người quen, điều thầm mong đang ẩn chỉ báo là có', async () => {
    setup()
    expect(await screen.findByRole('heading', { name: 'Lan' })).toBeInTheDocument()
    expect(screen.getByText(/người yêu · 24 tuổi · Vừa/)).toBeInTheDocument()
    expect(screen.getByText('🔒 Có điều thầm mong (đang ẩn)')).toBeInTheDocument()
  })

  it('chưa có ai: lời mời thêm người', async () => {
    vi.mocked(listDossiers).mockResolvedValue({ dossiers: [] })
    setup()
    expect(await screen.findByText(/chưa có ai ở đây/i)).toBeInTheDocument()
  })

  it('401 khi tải: báo hết phiên đăng nhập', async () => {
    vi.mocked(listDossiers).mockRejectedValue(new ApiRequestError(401, 'Cần đăng nhập'))
    const { onSessionExpired } = setup()
    await vi.waitFor(() => expect(onSessionExpired).toHaveBeenCalled())
  })

  it('tạo người quen: tên bắt buộc, đủ trường, giới hạn theo DOSSIER_LIMITS', async () => {
    vi.mocked(createDossier).mockImplementation(async (input) => ({ dossier: { ...lan, ...input, id: 'd2', hasSecretWish: !!input.secretWish } }))
    setup()
    await screen.findByRole('heading', { name: 'Lan' })
    await userEvent.click(screen.getByRole('button', { name: '+ Thêm người quen' }))
    const sheet = screen.getByRole('dialog', { name: 'Thêm người quen' })
    const save = within(sheet).getByRole('button', { name: 'Lưu người quen' })

    await userEvent.click(save)
    expect(within(sheet).getByText(/nhập tên/i)).toBeInTheDocument()
    expect(createDossier).not.toHaveBeenCalled()

    const name = within(sheet).getByLabelText('Tên hoặc cách bạn gọi')
    expect(name).toHaveAttribute('maxLength', String(DOSSIER_LIMITS.name))
    expect(within(sheet).getByLabelText('Mô tả thêm')).toHaveAttribute('maxLength', String(DOSSIER_LIMITS.description))
    await userEvent.type(name, 'Sếp Tuấn')
    expect(within(sheet).getByText(`8/${DOSSIER_LIMITS.name}`)).toBeInTheDocument()
    await userEvent.type(within(sheet).getByLabelText('Tuổi'), '45')
    await userEvent.type(within(sheet).getByLabelText('Người này không thích'), 'bị trễ hạn{Enter}')
    await userEvent.click(within(sheet).getByText('Thẳng thắn'))
    await userEvent.click(within(sheet).getByText('Trùm cuối'))
    await userEvent.click(within(sheet).getByText('Việt chêm Anh'))
    await userEvent.type(within(sheet).getByLabelText('Điều người này thầm mong'), 'muốn được báo trước')
    await userEvent.click(within(sheet).getByRole('switch', { name: 'Ẩn điều thầm mong' }))
    await userEvent.click(save)

    expect(createDossier).toHaveBeenCalledWith({
      ...emptyDossier(),
      name: 'Sếp Tuấn',
      age: 45,
      dislikes: ['bị trễ hạn'],
      commStyle: 'assertive',
      reasonDifficulty: 'boss',
      chatLang: 'mixed',
      secretWish: 'muốn được báo trước',
      hideSecretWish: true,
    })
    expect(await screen.findByRole('heading', { name: 'Sếp Tuấn' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('danh sách thích/không thích tối đa 8 mục', async () => {
    setup()
    await screen.findByRole('heading', { name: 'Lan' })
    await userEvent.click(screen.getByRole('button', { name: '+ Thêm người quen' }))
    const field = screen.getByLabelText('Người này thích')
    for (let i = 1; i <= DOSSIER_LIMITS.listItems; i++) await userEvent.type(field, `mục ${i}{Enter}`)
    expect(field).toBeDisabled()
    expect(screen.getByText(`${DOSSIER_LIMITS.listItems}/${DOSSIER_LIMITS.listItems} mục, mỗi mục tối đa ${DOSSIER_LIMITS.listItem} ký tự`)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ "mục 1"' }))
    expect(field).toBeEnabled()
  })

  describe('sửa hồ sơ có điều thầm mong đang ẩn', () => {
    beforeEach(() => {
      vi.mocked(updateDossier).mockImplementation(async (_id, input) => ({ dossier: { ...lan, ...input, secretWish: null } }))
    })
    const openEditor = async () => {
      setup()
      await userEvent.click(await screen.findByRole('button', { name: 'Sửa Lan' }))
      return screen.getByRole('dialog', { name: 'Sửa hồ sơ Lan' })
    }

    it('để trống thì gửi null (giữ nguyên điều cũ)', async () => {
      const sheet = await openEditor()
      expect(within(sheet).getByText('🔒 Đã có điều thầm mong (đang ẩn)')).toBeInTheDocument()
      await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu thay đổi' }))
      expect(updateDossier).toHaveBeenCalledWith('d1', expect.objectContaining({ secretWish: null, hideSecretWish: true }))
    })

    it('gõ điều mới thì gửi điều mới', async () => {
      const sheet = await openEditor()
      await userEvent.type(within(sheet).getByLabelText('Viết điều thầm mong mới'), 'muốn được ôm')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu thay đổi' }))
      expect(updateDossier).toHaveBeenCalledWith('d1', expect.objectContaining({ secretWish: 'muốn được ôm' }))
    })

    it('bấm xoá thì gửi chuỗi rỗng', async () => {
      const sheet = await openEditor()
      await userEvent.click(within(sheet).getByRole('button', { name: 'Xoá điều thầm mong' }))
      expect(within(sheet).getByText('Sẽ xoá điều thầm mong khi lưu.')).toBeInTheDocument()
      await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu thay đổi' }))
      expect(updateDossier).toHaveBeenCalledWith('d1', expect.objectContaining({ secretWish: '' }))
    })

    it('lỗi server: sheet giữ nguyên và báo lỗi', async () => {
      vi.mocked(updateDossier).mockRejectedValue(new ApiRequestError(400, 'Tên dài quá'))
      const sheet = await openEditor()
      await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu thay đổi' }))
      expect(await within(sheet).findByRole('alert')).toHaveTextContent('Tên dài quá')
      expect(within(sheet).getByLabelText('Tên hoặc cách bạn gọi')).toHaveValue('Lan')
    })
  })

  it('xoá có hỏi lại; chọn giữ lại thì không xoá', async () => {
    vi.mocked(deleteDossier).mockResolvedValue(undefined)
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Xoá Lan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Giữ lại' }))
    expect(deleteDossier).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Xoá Lan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xoá hồ sơ' }))
    expect(deleteDossier).toHaveBeenCalledWith('d1')
    expect(await screen.findByText(/chưa có ai ở đây/i)).toBeInTheDocument()
  })

  it('"Tập với người này" mở phiên bằng dossierId theo cách tập đã chọn', async () => {
    vi.mocked(startRehearsal).mockResolvedValue(started)
    const { onStarted } = setup()
    await screen.findByRole('heading', { name: 'Lan' })
    await userEvent.click(screen.getByText('Nói chuyện khó'))
    await userEvent.click(screen.getByText('Tự do'))
    await userEvent.click(screen.getByRole('button', { name: 'Tập với Lan' }))
    expect(startRehearsal).toHaveBeenCalledWith({ dossierId: 'd1', mode: 'unlimited', channel: 'chat', goalType: 'difficult_talk' })
    expect(onStarted).toHaveBeenCalledWith(started)
  })

  it('chọn kênh "Email / Tâm thư" thì phiên mở bằng channel email', async () => {
    vi.mocked(startRehearsal).mockResolvedValue(started)
    setup()
    await screen.findByRole('heading', { name: 'Lan' })
    await userEvent.click(screen.getByText('Email / Tâm thư'))
    expect(screen.getByText(/viết thư dài, tối đa 3 bức/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tập với Lan' }))
    expect(startRehearsal).toHaveBeenCalledWith({ dossierId: 'd1', mode: 'ranked', channel: 'email' })
  })

  it('W4: "Ghi chú về người này" mở sổ tay của đúng người đó', async () => {
    vi.mocked(listDossiers).mockResolvedValue({ dossiers: [lan] })
    const onOpenNotes = vi.fn()
    render(<PeopleScreen onBack={() => {}} onStarted={() => {}} onSessionExpired={() => {}} onOpenNotes={onOpenNotes} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ghi chú về Lan' }))
    expect(onOpenNotes).toHaveBeenCalledWith(lan)
  })
})

