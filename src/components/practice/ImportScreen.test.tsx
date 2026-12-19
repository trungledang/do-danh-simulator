// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportResponse, RehearsalState } from '../../../shared/contract'
import { ApiRequestError } from '../../lib/apiError'
import { emptyDossier } from '../../lib/dossierForm'
import { loadImage } from '../../lib/imageImport'
import { importScreenshot, importText, startRehearsal } from '../../lib/rehearsalApi'
import ImportScreen from './ImportScreen'

vi.mock('../../lib/rehearsalApi', () => ({ importScreenshot: vi.fn(), importText: vi.fn(), startRehearsal: vi.fn(), createDossier: vi.fn() }))
vi.mock('../../lib/imageImport', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../lib/imageImport')>()), loadImage: vi.fn() }))

// jsdom không vẽ canvas: giả 2D context để biết đã vẽ gì, và dữ liệu xuất ra là bản "đã che"
const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), clearRect: vi.fn(), fillStyle: '' }
const MASKED = 'TUFTS0VE' // "MASKED"
HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as unknown as HTMLCanvasElement['getContext']
HTMLCanvasElement.prototype.toDataURL = vi.fn(() => `data:image/png;base64,${MASKED}`)

const mock: ImportResponse = {
  partnerName: 'Lan',
  partnerFeeling: 'đang dỗi',
  reason: 'bạn trả lời tin nhắn quá muộn',
  subtext: 'Lan không giận chuyện bận, Lan muốn biết mình vẫn được ưu tiên.',
  messages: [
    { speaker: 'partner', text: 'Sao giờ mới trả lời?' },
    { speaker: 'user', text: 'Xin lỗi, hôm nay mình bận quá' },
    { speaker: 'partner', text: 'Lúc nào cũng bận.' },
  ],
  draft: { ...emptyDossier(), name: 'Lan' },
  chatLang: 'vi',
  source: 'mock',
}
const state = { token: 't', partnerName: 'Lan', opening: 'Xin lỗi, hôm nay mình bận quá' } as RehearsalState

const setup = () => {
  const onStarted = vi.fn()
  render(<ImportScreen isLoggedIn={false} onBack={() => {}} onStarted={onStarted} onSessionExpired={() => {}} />)
  return { onStarted }
}
const picker = () => screen.getByLabelText('Chọn ảnh chụp đoạn chat')
const smallPng = () => new File(['ORIGINAL'], 'chat.png', { type: 'image/png' })

async function pickAndMask() {
  await userEvent.upload(picker(), smallPng())
  const canvas = await screen.findByRole('img', { name: /ảnh chụp đoạn chat/i })
  // ảnh 400×800 hiện ở khung 100×200: mỗi điểm trên màn = 4 điểm ảnh
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 200, right: 100, bottom: 200, x: 0, y: 0, toJSON: () => ({}) })
  fireEvent.pointerDown(canvas, { clientX: 10, clientY: 20, pointerId: 1 })
  fireEvent.pointerMove(canvas, { clientX: 35, clientY: 30, pointerId: 1 })
  fireEvent.pointerUp(canvas, { clientX: 35, clientY: 30, pointerId: 1 })
  return canvas
}

beforeEach(() => {
  vi.mocked(importScreenshot).mockReset().mockResolvedValue(mock)
  vi.mocked(importText).mockReset().mockResolvedValue(mock)
  vi.mocked(startRehearsal).mockReset().mockResolvedValue(state)
  vi.mocked(loadImage).mockReset().mockResolvedValue({ source: {} as CanvasImageSource, width: 400, height: 800 })
  ctx.fillRect.mockClear()
})

describe('ImportScreen', () => {
  it('ảnh lớn hơn 5MB bị từ chối ngay trên máy, không đọc, không gửi', async () => {
    setup()
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    await userEvent.upload(picker(), big)
    expect(await screen.findByRole('alert')).toHaveTextContent('lớn hơn 5MB')
    expect(loadImage).not.toHaveBeenCalled()
    expect(importScreenshot).not.toHaveBeenCalled()
  })

  it('che ảnh rồi gửi: chỉ gửi bản đã che, ô đen đúng chỗ; có dòng minh bạch', async () => {
    setup()
    expect(screen.getByText(/ảnh chỉ gửi qua ai để đọc ngữ cảnh, không lưu trên server của dỗ dành/i)).toBeInTheDocument()
    await pickAndMask()
    expect(screen.getByText('Đã che 1 chỗ.')).toBeInTheDocument()
    ctx.fillRect.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Gửi ảnh đã che' }))
    expect(importScreenshot).toHaveBeenCalledWith({ imageBase64: MASKED, mimeType: 'image/png' })
    expect(vi.mocked(importScreenshot).mock.calls[0][0].imageBase64).not.toBe(btoa('ORIGINAL'))
    expect(ctx.fillRect).toHaveBeenCalledWith(40, 80, 100, 40)
  })

  it('hoàn tác và bỏ hết ô che', async () => {
    setup()
    await pickAndMask()
    await userEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect(screen.getByText('Chưa che chỗ nào.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bỏ hết ô che' })).toBeDisabled()
  })

  it('thẻ xác nhận: Đổi vai lật hai bên và đổi câu mở đầu, bối cảnh gửi đi', async () => {
    const { onStarted } = setup()
    await pickAndMask()
    await userEvent.click(screen.getByRole('button', { name: 'Gửi ảnh đã che' }))
    const sheet = await screen.findByRole('dialog', { name: 'AI đọc được gì?' })
    expect(within(sheet).getByRole('region', { name: 'AI hiểu' })).toHaveTextContent(
      'AI hiểu: Lan đang dỗi vì bạn trả lời tin nhắn quá muộn. Bên trái là đối phương, bên phải là bạn.',
    )
    expect(within(sheet).getByRole('region', { name: 'Ẩn ý' })).toHaveTextContent('Lan muốn biết mình vẫn được ưu tiên')
    const first = () => within(sheet).getByText('Sao giờ mới trả lời?').closest('li')
    expect(first()).toHaveAttribute('data-speaker', 'partner')

    await userEvent.click(within(sheet).getByRole('button', { name: '⇄ Đổi vai' }))
    expect(first()).toHaveAttribute('data-speaker', 'user')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Vào phòng tập' }))
    expect(startRehearsal).toHaveBeenCalledWith({
      character: { ...mock.draft, defaultReason: mock.reason },
      seed: [{ role: 'user', text: 'Sao giờ mới trả lời?' }],
      opening: 'Xin lỗi, hôm nay mình bận quá',
      mode: 'ranked',
      channel: 'chat',
    })
    expect(onStarted).toHaveBeenCalledWith(state, [{ role: 'user', text: 'Sao giờ mới trả lời?' }])
  })

  it('không đổi vai: opening là tin cuối của đối phương; sửa tên thì nhân vật đổi tên', async () => {
    setup()
    await pickAndMask()
    await userEvent.click(screen.getByRole('button', { name: 'Gửi ảnh đã che' }))
    const sheet = await screen.findByRole('dialog', { name: 'AI đọc được gì?' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sửa tên, cảm xúc, lý do' }))
    const name = within(sheet).getByLabelText('Tên đối phương')
    await userEvent.clear(name)
    await userEvent.click(within(sheet).getByText('Nói chuyện khó'))
    await userEvent.type(name, 'Bé Lan')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Vào phòng tập' }))
    const req = vi.mocked(startRehearsal).mock.calls[0][0]
    expect(req.goalType).toBe('difficult_talk')
    expect(req.opening).toBe('Lúc nào cũng bận.')
    expect(req.seed).toHaveLength(2)
    expect(req.character?.name).toBe('Bé Lan')
  })

  it('503 (AI chưa đọc được ảnh): mở ô dán chữ, gửi /api/import/text', async () => {
    vi.mocked(importScreenshot).mockRejectedValue(new ApiRequestError(503, 'Chưa đọc được ảnh', { fallback: 'paste' }))
    setup()
    await pickAndMask()
    await userEvent.click(screen.getByRole('button', { name: 'Gửi ảnh đã che' }))
    expect(await screen.findByText(/lúc này ai chưa đọc được ảnh/i)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Đoạn chat'), 'Lan: Sao giờ mới trả lời?{Enter}Mình: Xin lỗi')
    await userEvent.click(screen.getByRole('button', { name: 'Đọc đoạn chat' }))
    expect(importText).toHaveBeenCalledWith({ text: 'Lan: Sao giờ mới trả lời?\nMình: Xin lỗi' })
    expect(await screen.findByRole('dialog', { name: 'AI đọc được gì?' })).toBeInTheDocument()
  })

  it('429 hết lượt đọc ảnh (kèm fallback) cũng mở ô dán chữ', async () => {
    vi.mocked(importScreenshot).mockRejectedValue(new ApiRequestError(429, 'Hết lượt đọc ảnh', { fallback: 'paste', retryAfterSeconds: 3600 }))
    setup()
    await pickAndMask()
    await userEvent.click(screen.getByRole('button', { name: 'Gửi ảnh đã che' }))
    expect(await screen.findByLabelText('Đoạn chat')).toBeInTheDocument()
  })

  it('dán chữ là lựa chọn luôn có sẵn', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Dán chữ đoạn chat thay vì ảnh' }))
    expect(screen.getByLabelText('Đoạn chat')).toBeInTheDocument()
    expect(screen.queryByText(/lúc này ai chưa đọc được ảnh/i)).not.toBeInTheDocument()
  })
})
