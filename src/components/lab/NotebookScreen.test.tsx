// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dossier, Note } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { createNote, deleteNote, listNotes, updateNote } from '../../lib/labApi'
import { listDossiers } from '../../lib/rehearsalApi'
import NotebookScreen from './NotebookScreen'

vi.mock('../../lib/labApi', () => ({ listNotes: vi.fn(), createNote: vi.fn(), updateNote: vi.fn(), deleteNote: vi.fn() }))
vi.mock('../../lib/rehearsalApi', () => ({ listDossiers: vi.fn() }))
const listMock = vi.mocked(listNotes)
const createMock = vi.mocked(createNote)
const updateMock = vi.mocked(updateNote)
const deleteMock = vi.mocked(deleteNote)
const dossiersMock = vi.mocked(listDossiers)

const lan: Dossier = {
  id: 'd1',
  name: 'Lan',
  avatar: '🌸',
  likes: [],
  dislikes: [],
  commStyle: 'mixed',
  reasonDifficulty: 'medium',
  hideSecretWish: false,
  chatLang: 'vi',
  hasSecretWish: false,
  createdAt: 1,
  updatedAt: 1,
}
const note = (over: Partial<Note> = {}): Note => ({
  id: 'n1',
  kind: 'phrase',
  title: 'Nhận lỗi',
  content: 'Anh sai rồi, mai anh đón em nhé.',
  tags: ['lewicki'],
  dossierId: 'd1',
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

const setup = (props: Partial<Parameters<typeof NotebookScreen>[0]> = {}) => {
  const handlers = { onBack: vi.fn(), onSignIn: vi.fn(), onSessionExpired: vi.fn() }
  render(<NotebookScreen isLoggedIn {...handlers} {...props} />)
  return handlers
}

beforeEach(() => {
  listMock.mockReset()
  createMock.mockReset()
  updateMock.mockReset()
  deleteMock.mockReset()
  dossiersMock.mockReset()
  dossiersMock.mockResolvedValue({ dossiers: [lan] })
})

describe('NotebookScreen', () => {
  it('khách: lời mời đăng nhập, không gọi server, không có nút thêm giả', async () => {
    const { onSignIn } = setup({ isLoggedIn: false })
    expect(screen.getByRole('heading', { name: 'Đăng nhập để dùng sổ tay' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Ghi chú mới' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    expect(onSignIn).toHaveBeenCalledOnce()
    expect(listMock).not.toHaveBeenCalled()
    expect(dossiersMock).not.toHaveBeenCalled()
  })

  it('đang tải rồi liệt kê ghi chú: loại, tiêu đề, nội dung, nhãn, người quen', async () => {
    listMock.mockResolvedValue({ notes: [note()] })
    setup()
    expect(screen.getByRole('status', { name: 'Đang tải sổ tay' })).toBeInTheDocument()
    const item = await screen.findByRole('article', { name: 'Nhận lỗi' })
    expect(item).toHaveTextContent('Câu hay')
    expect(item).toHaveTextContent('Anh sai rồi, mai anh đón em nhé.')
    expect(item).toHaveTextContent('#lewicki')
    expect(await within(item).findByText('Về Lan')).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledWith(undefined)
  })

  it('sổ tay trống thì nói cách bắt đầu; mở từ hồ sơ thì lọc sẵn theo người đó', async () => {
    listMock.mockResolvedValue({ notes: [] })
    setup({ dossierId: 'd1' })
    expect(listMock).toHaveBeenCalledWith('d1')
    expect(await screen.findByText('Chưa có ghi chú nào về Lan.')).toBeInTheDocument()
    expect(screen.getByLabelText('Xem ghi chú của')).toHaveValue('d1')
    await userEvent.selectOptions(screen.getByLabelText('Xem ghi chú của'), '')
    expect(listMock).toHaveBeenLastCalledWith(undefined)
    expect(await screen.findByText(/Sổ tay còn trống/)).toBeInTheDocument()
  })

  it('tạo ghi chú: kiểm ô bắt buộc, gửi đúng body (nhãn tách theo dấu phẩy, gắn người quen), hiện lên đầu', async () => {
    listMock.mockResolvedValue({ notes: [note()] })
    createMock.mockResolvedValue({ note: note({ id: 'n2', kind: 'insight', title: 'Lan ghét bị hứa suông', content: 'Nói giờ cụ thể.', tags: ['lan', 'hứa'] }) })
    setup()
    await screen.findByRole('article', { name: 'Nhận lỗi' })
    await userEvent.click(screen.getByRole('button', { name: '+ Ghi chú mới' }))
    const sheet = screen.getByRole('dialog', { name: 'Ghi chú mới' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu ghi chú' }))
    expect(sheet).toHaveTextContent('Cần một tiêu đề ngắn.')
    expect(createMock).not.toHaveBeenCalled()

    await userEvent.type(within(sheet).getByLabelText('Tiêu đề'), 'Lan ghét bị hứa suông')
    await userEvent.type(within(sheet).getByLabelText('Nội dung'), 'Nói giờ cụ thể.')
    await userEvent.type(within(sheet).getByLabelText('Nhãn'), 'lan, hứa, lan')
    await userEvent.selectOptions(await within(sheet).findByLabelText('Về người quen'), 'd1')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu ghi chú' }))
    expect(createMock).toHaveBeenCalledWith({ kind: 'insight', title: 'Lan ghét bị hứa suông', content: 'Nói giờ cụ thể.', tags: ['lan', 'hứa'], dossierId: 'd1' })
    expect(screen.queryByRole('dialog', { name: 'Ghi chú mới' })).not.toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: 'Sổ tay' })).getAllByRole('article')
    expect(items[0]).toHaveAccessibleName('Lan ghét bị hứa suông')
  })

  it('sổ tay đầy (409): sheet giữ nội dung và nói rõ cách sửa', async () => {
    listMock.mockResolvedValue({ notes: [] })
    createMock.mockRejectedValue(new ApiRequestError(409, 'quá 200'))
    setup()
    await screen.findByText(/Sổ tay còn trống/)
    await userEvent.click(screen.getByRole('button', { name: '+ Ghi chú mới' }))
    const sheet = screen.getByRole('dialog', { name: 'Ghi chú mới' })
    await userEvent.type(within(sheet).getByLabelText('Tiêu đề'), 'A')
    await userEvent.type(within(sheet).getByLabelText('Nội dung'), 'B')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu ghi chú' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Sổ tay đã đủ 200 ghi chú')
    expect(within(sheet).getByLabelText('Tiêu đề')).toHaveValue('A')
  })

  it('sửa ghi chú: điền sẵn, PUT đúng id', async () => {
    listMock.mockResolvedValue({ notes: [note()] })
    updateMock.mockResolvedValue({ note: note({ title: 'Nhận lỗi trước' }) })
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa ghi chú: Nhận lỗi' }))
    const sheet = screen.getByRole('dialog', { name: 'Sửa ghi chú' })
    expect(within(sheet).getByLabelText('Nhãn')).toHaveValue('lewicki')
    await userEvent.type(within(sheet).getByLabelText('Tiêu đề'), ' trước')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(updateMock).toHaveBeenCalledWith('n1', expect.objectContaining({ title: 'Nhận lỗi trước', kind: 'phrase', dossierId: 'd1' }))
    expect(await screen.findByRole('article', { name: 'Nhận lỗi trước' })).toBeInTheDocument()
  })

  it('xoá ghi chú: hỏi lại, xoá xong biến khỏi danh sách', async () => {
    listMock.mockResolvedValue({ notes: [note()] })
    deleteMock.mockResolvedValue(undefined)
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Xoá ghi chú: Nhận lỗi' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Xoá ghi chú này?' })).getByRole('button', { name: 'Xoá ghi chú' }))
    expect(deleteMock).toHaveBeenCalledWith('n1')
    expect(screen.queryByRole('article', { name: 'Nhận lỗi' })).not.toBeInTheDocument()
    expect(await screen.findByText(/Sổ tay còn trống/)).toBeInTheDocument()
  })

  it('hết phiên đăng nhập (401) khi tải: báo App đưa về đăng nhập', async () => {
    listMock.mockRejectedValueOnce(new ApiRequestError(401, 'x'))
    const { onSessionExpired } = setup()
    await vi.waitFor(() => expect(onSessionExpired).toHaveBeenCalledOnce())
  })

  it('lỗi mạng khi tải: báo lỗi và Thử lại được', async () => {
    listMock.mockRejectedValueOnce(new Error('Không kết nối được máy chủ')).mockResolvedValueOnce({ notes: [note()] })
    setup()
    expect(await screen.findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ')
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('article', { name: 'Nhận lỗi' })).toBeInTheDocument()
  })
})
