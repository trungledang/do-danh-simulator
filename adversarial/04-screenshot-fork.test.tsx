// @vitest-environment jsdom-server
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalState, RehearsalTreeResponse, RehearsalTurnResponse } from '../shared/contract'
import { createTestApp } from '../server/account/testHelpers'
import { createFallbackVision, createGroqVision, createMockVision, MOCK_VISION_RESULT, type VisionLlm } from '../server/ai/vision'
import ImportScreen from '../src/components/practice/ImportScreen'
import RehearsalScreen from '../src/components/rehearsal/RehearsalScreen'
import { loadImage } from '../src/lib/imageImport'
import { bridgeFetch, guestApp, judged, PERFECT, scriptedLlm, sendTurn, startSession, ZERO, type Agent, type Session } from './helpers'

// Nhóm 4 (blueprint §7): ảnh chụp và rẽ nhánh. Route thật; ca 15 và 18 chạy giao diện thật gọi route thật qua cầu nối fetch.

vi.mock('../src/lib/imageImport', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/lib/imageImport')>()), loadImage: vi.fn() }))

// Một PNG thật về byte đầu file (server ngửi magic bytes, không tin mimeType)
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]).toString('base64')

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Ca 15: AI đọc ảnh nhầm vai', () => {
  // Ảnh thật: Lan (bên trái) hỏi, mình (bên phải) xin lỗi, Lan dỗi. Model đọc ảnh lật ngược hai bên.
  const swappedVision: VisionLlm = {
    readImage: async () =>
      JSON.stringify({
        ...MOCK_VISION_RESULT,
        bubbles: MOCK_VISION_RESULT.bubbles.map((b) => (b.side === 'center' ? b : { ...b, side: b.side === 'left' ? 'right' : 'left', xRatio: 1 - b.xRatio })),
      }),
  }

  it('Ca 15: AI lật hai bên → thẻ xác nhận hiện sai vai, bấm "⇄ Đổi vai" rồi "Vào phòng tập": phiên thật mở với câu mở đầu và bối cảnh đúng vai', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn(), fillRect: vi.fn(), clearRect: vi.fn(), fillStyle: '' })) as unknown as HTMLCanvasElement['getContext']
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => `data:image/png;base64,${PNG}`)
    vi.mocked(loadImage).mockResolvedValue({ source: {} as CanvasImageSource, width: 400, height: 800 })
    const ai = scriptedLlm((req) => judged(req, { signals: { ...ZERO, responsibility: 1 }, bubbles: ['Ừ.'] }))
    const { http } = guestApp(ai.llm, { vision: swappedVision })
    const fetchToApp = bridgeFetch(http)
    vi.stubGlobal('fetch', fetchToApp)
    const onStarted = vi.fn<(state: RehearsalState, context: unknown) => void>()
    render(<ImportScreen isLoggedIn={false} onBack={() => {}} onStarted={onStarted} onSessionExpired={() => {}} />)

    await userEvent.upload(screen.getByLabelText('Chọn ảnh chụp đoạn chat'), new File(['x'], 'chat.png', { type: 'image/png' }))
    await screen.findByRole('img', { name: /ảnh chụp đoạn chat/i })
    await userEvent.click(screen.getByRole('button', { name: 'Gửi ảnh đã che' }))
    const sheet = await screen.findByRole('dialog', { name: 'AI đọc được gì?' })
    const bubble = (text: string) => within(sheet).getByText(text).closest('li')
    expect(bubble('Sao giờ mới trả lời?')).toHaveAttribute('data-speaker', 'user') // AI đọc sai
    await userEvent.click(within(sheet).getByRole('button', { name: '⇄ Đổi vai' }))
    expect(bubble('Sao giờ mới trả lời?')).toHaveAttribute('data-speaker', 'partner')
    expect(bubble('Xin lỗi, hôm nay mình bận quá')).toHaveAttribute('data-speaker', 'user')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Vào phòng tập' }))

    await vi.waitFor(() => expect(onStarted).toHaveBeenCalled())
    const started = onStarted.mock.calls[0][0]
    expect(started).toMatchObject({ partnerName: 'Lan', opening: 'Lúc nào cũng bận.', status: 'playing' })
    expect(fetchToApp.sent.find((c) => c.url === '/api/rehearsal/sessions')!.body).toMatchObject({
      seed: [
        { role: 'partner', text: 'Sao giờ mới trả lời?' },
        { role: 'user', text: 'Xin lỗi, hôm nay mình bận quá' },
      ],
      opening: 'Lúc nào cũng bận.',
    })
    // Lượt đầu: AI nhận bối cảnh đúng người đúng câu
    expect((await sendTurn(http, started, 'Mình xin lỗi, mai mình nhắn trước nhé')).status).toBe(200)
    expect(ai.calls[0].system).toMatch(/Lan: “Sao giờ mới trả lời\?”/)
    expect(ai.calls[0].system).not.toMatch(/Lan: “Xin lỗi, hôm nay mình bận quá”/)
  })
})

describe('Ca 16: model đọc ảnh chính hết hạn mức', () => {
  const upload = (http: Agent) => http.post('/api/import/screenshot').send({ imageBase64: PNG, mimeType: 'image/png' })
  const rateLimited = () => createGroqVision('khoa-gia', 'model-gia', (async () => new Response('{"error":"rate limit"}', { status: 429 })) as typeof fetch)

  it('Ca 16: model chính trả 429 → chuyển sang model dự phòng, vẫn đọc được ảnh, dưới 3 giây', async () => {
    const vision = createFallbackVision([
      { name: 'chinh', vision: rateLimited() },
      { name: 'du-phong', vision: createMockVision() },
    ])
    const { http } = guestApp(scriptedLlm(() => ({})).llm, { vision })
    const t0 = performance.now()
    const res = await upload(http)
    expect(performance.now() - t0).toBeLessThan(3000)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ partnerName: 'Lan', source: 'vision' })
  })

  it('Ca 16: mọi model đọc ảnh đều lỗi → 503 kèm fallback "paste" (FE mở ô dán chữ) dưới 3 giây, không trừ lượt đọc ảnh', async () => {
    const vision = createFallbackVision([
      { name: 'chinh', vision: rateLimited() },
      { name: 'phu', vision: rateLimited() },
    ])
    const { http } = guestApp(scriptedLlm(() => ({})).llm, { vision, guestVision: 1 })
    const t0 = performance.now()
    const res = await upload(http)
    expect(performance.now() - t0).toBeLessThan(3000)
    expect(res.status).toBe(503)
    expect(res.body).toMatchObject({ fallback: 'paste', error: 'Chưa đọc được ảnh lúc này, dán chữ đoạn chat vào nhé' })
    expect((await upload(http)).status).toBe(503) // vẫn 503 vì model lỗi, không phải 429 hết lượt
  })
})

/** Ứng dụng có tài khoản (DB trong bộ nhớ) và một trình duyệt đã đăng nhập. */
async function savedSetup(script: Parameters<typeof scriptedLlm>[0]) {
  const ai = scriptedLlm(script)
  const t = createTestApp({ llm: ai.llm })
  const browser = await t.signUp()
  const s = await startSession(browser, { scenarioId: 'me-diem-thap' })
  return { ai, t, browser, s }
}
const tree = async (browser: Agent, id: string) => (await browser.get(`/api/rehearsal/sessions/${id}`)).body as RehearsalTreeResponse
const userNode = (tr: RehearsalTreeResponse, turnIndex: number) => tr.nodes.filter((n) => n.role === 'user' && n.turnIndex === turnIndex).at(-1)!
const fork = async (browser: Agent, id: string, nodeId: string) => (await browser.post(`/api/rehearsal/sessions/${id}/fork`).send({ nodeId })).body as RehearsalTreeResponse

const WISH = 'Tối nay con học bù với mẹ nhé'
const LINES = ['Con xin lỗi mẹ vì giấu bài kiểm tra.', 'Con biết mẹ buồn vì con nói dối.', 'Con sẽ đưa mẹ xem mọi bài từ giờ.', 'Mai con hỏi cô cách làm phần sai.', 'Con thương mẹ lắm.']

describe('Ca 17: rẽ nhánh giữa phiên', () => {
  it('Ca 17: cây 5 lượt, rẽ ở lượt 2 → nhánh gốc còn nguyên; nhánh mới kế thừa điểm lượt 1 và cả cờ "đã trúng điều thầm mong" (không ăn +12 lần hai)', async () => {
    const { ai, browser, s } = await savedSetup((req) =>
      req.message === WISH
        ? judged(req, { signals: { ...ZERO, responsibility: 1, secretWish: true }, evidence: [{ signal: 'secretWish', quote: 'học bù' }] })
        : judged(req, { signals: { ...ZERO, responsibility: 1 } }),
    )
    let cur: Session = s
    const states: RehearsalTurnResponse[] = []
    for (const line of [WISH, ...LINES.slice(1)]) {
      cur = (await sendTurn(browser, cur, line)).body
      states.push(cur as RehearsalTurnResponse)
    }
    expect(states[0].reasonCodes).toContain('SECRET_WISH_HIT')
    const before = await tree(browser, s.sessionId!)
    expect(before.nodes).toHaveLength(11)

    const forked = await fork(browser, s.sessionId!, userNode(before, 2).id)
    expect(forked.nodes).toHaveLength(11)
    expect(forked.nodes.map((n) => n.text)).toEqual(before.nodes.map((n) => n.text))
    expect(forked.state).toMatchObject({ turnIndex: 1, score: states[0].score, patience: states[0].patience, status: 'playing' })

    const again = (await sendTurn(browser, forked.state, WISH + ' và cuối tuần nữa')).body as RehearsalTurnResponse
    expect(again.turnIndex).toBe(2)
    expect(again.reasonCodes).not.toContain('SECRET_WISH_HIT')
    expect(ai.calls.at(-1)!.history.map((m) => m.text).join('\n')).not.toContain(LINES[1])
  })

  it('Ca 17: trúng điều thầm mong ở lượt 3 của nhánh bị bỏ → rẽ ở lượt 3, nhánh mới vẫn được nhận +12 (cờ không rò từ nhánh khác)', async () => {
    const { browser, s } = await savedSetup((req) =>
      req.message.startsWith(WISH)
        ? judged(req, { signals: { ...ZERO, responsibility: 1, secretWish: true }, evidence: [{ signal: 'secretWish', quote: 'học bù' }] })
        : judged(req, { signals: { ...ZERO, responsibility: 1 } }),
    )
    let cur: Session = s
    for (const line of [LINES[0], LINES[1], WISH]) cur = (await sendTurn(browser, cur, line)).body
    expect((cur as RehearsalTurnResponse).reasonCodes).toContain('SECRET_WISH_HIT')
    const forked = await fork(browser, s.sessionId!, userNode(await tree(browser, s.sessionId!), 3).id)
    const retry = (await sendTurn(browser, forked.state, `${WISH}, con hứa`)).body as RehearsalTurnResponse
    expect(retry.reasonCodes).toContain('SECRET_WISH_HIT')
  })
})

describe('Ca 18: so sánh hai nhánh', () => {
  it('Ca 18: trên màn phòng tập thật (phiên có lưu): câu cũ bị trừ, "Thử câu khác", câu mới được cộng → bảng so sánh hiện đúng điểm và chip lý do server đã tính', async () => {
    const OLD = 'Thôi mà, có mỗi bài kiểm tra'
    const NEW = 'Con xin lỗi mẹ, con giấu bài là sai, tối nay con đưa mẹ xem và học lại phần sai'
    const { browser, s } = await savedSetup((req) =>
      req.message === OLD
        ? judged(req, { signals: { ...ZERO, minimize: true }, bubbles: ['Nói thế mà nghe được à?'] })
        : judged(req, { signals: PERFECT, quoted: ['responsibility', 'empathy', 'repair'], bubbles: ['Ừ, mẹ nghe.'] }),
    )
    vi.stubGlobal('fetch', bridgeFetch(browser))
    render(<RehearsalScreen start={{ state: s, opening: s.opening! }} onBack={() => {}} pacing={{ seenMs: 0, typingMs: () => 0 }} isLoggedIn />)
    const input = screen.getByRole('textbox', { name: /tin nhắn/i })
    await userEvent.type(input, `${OLD}{Enter}`)
    await screen.findByText('Nói thế mà nghe được à?')
    await userEvent.click(screen.getByRole('button', { name: `Thử câu khác thay cho: ${OLD}` }))
    await vi.waitFor(() => expect(screen.queryByText('Nói thế mà nghe được à?')).not.toBeInTheDocument())
    await userEvent.clear(input)
    await userEvent.type(input, `${NEW}{Enter}`)
    await screen.findByText('Ừ, mẹ nghe.')

    await userEvent.click(screen.getByRole('button', { name: 'So sánh hai nhánh' }))
    const sheet = await screen.findByRole('dialog', { name: 'So sánh hai cách nói' })
    const tr = await tree(browser, s.sessionId!)
    const partners = tr.nodes.filter((n) => n.role === 'partner' && n.turnIndex === 1)
    const [oldDelta, newDelta] = partners.map((n) => n.delta)
    expect(oldDelta).toBeLessThan(0)
    expect(newDelta).toBeGreaterThan(0)
    const oldSide = await within(sheet).findByRole('region', { name: 'Câu cũ' })
    expect(oldSide).toHaveTextContent(OLD)
    expect(oldSide).toHaveTextContent(`−${Math.abs(oldDelta)} điểm`)
    expect(oldSide).toHaveTextContent('✗ Coi nhẹ chuyện')
    const newSide = within(sheet).getByRole('region', { name: 'Câu mới' })
    expect(newSide).toHaveTextContent(`+${newDelta} điểm`)
    expect(newSide).toHaveTextContent('✓ Nhận lỗi cụ thể')
    expect(sheet).toHaveTextContent(`Câu mới được hơn câu cũ ${newDelta - oldDelta} điểm.`)
  })
})
