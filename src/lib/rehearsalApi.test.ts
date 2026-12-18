import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DossierInput } from '../../shared/contract'
import {
  checkPresend,
  createDossier,
  deleteDossier,
  draftDossier,
  forkRehearsal,
  getRehearsalTree,
  importScreenshot,
  importText,
  listDossiers,
  postRehearsalTurn,
  startRehearsal,
  updateDossier,
} from './rehearsalApi'

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)
afterEach(() => fetchMock.mockReset())

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const call = (i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit]
  return { url, method: init.method, body: init.body ? JSON.parse(init.body as string) : undefined }
}

const input: DossierInput = {
  name: 'Lan',
  likes: [],
  dislikes: [],
  commStyle: 'mixed',
  reasonDifficulty: 'medium',
  hideSecretWish: false,
  chatLang: 'vi',
}

describe('rehearsalApi', () => {
  it('đúng đường dẫn và method cho từng route W1/W2', async () => {
    fetchMock.mockImplementation(async () => ok({}))
    await startRehearsal({ dossierId: 'd1' })
    await postRehearsalTurn({ sessionId: 's1', message: 'hi', turnIndex: 0 })
    await getRehearsalTree('s/1')
    await forkRehearsal('s1', { nodeId: 'n2' })
    await listDossiers()
    await createDossier(input)
    await updateDossier('d1', input)
    await draftDossier({ text: 'mẹ mình, giận vì về muộn' })
    await importScreenshot({ imageBase64: 'AAA', mimeType: 'image/png' })
    await importText({ text: 'Lan: sao giờ mới trả lời' })
    expect(fetchMock.mock.calls.map((_, i) => `${call(i).method} ${call(i).url}`)).toEqual([
      'POST /api/rehearsal/sessions',
      'POST /api/rehearsal/turn',
      'GET /api/rehearsal/sessions/s%2F1',
      'POST /api/rehearsal/sessions/s1/fork',
      'GET /api/dossiers',
      'POST /api/dossiers',
      'PUT /api/dossiers/d1',
      'POST /api/dossiers/draft',
      'POST /api/import/screenshot',
      'POST /api/import/text',
    ])
    expect(call(3).body).toEqual({ nodeId: 'n2' })
    expect(call(6).body).toEqual(input)
  })

  it('checkPresend: POST /api/presend gửi nguyên body, trả kết quả', async () => {
    const result = { impact: 'good', forecast: 'Người nhận thấy được tôn trọng.', reasonCodes: [], highlights: [], suggestions: ['a', 'b'], isPartial: false }
    fetchMock.mockResolvedValueOnce(ok(result))
    const req = { text: 'Em xin lỗi', context: 'người yêu', channel: 'chat', goalType: 'apology', chatLang: 'vi' } as const
    await expect(checkPresend(req)).resolves.toEqual(result)
    expect(call()).toEqual({ url: '/api/presend', method: 'POST', body: req })
  })

  it('checkPresend: 429 giữ câu của server và giây phải chờ', async () => {
    fetchMock.mockResolvedValueOnce(ok({ error: 'Hôm nay bạn đã dùng hết lượt AI', retryAfterSeconds: 60 }, 429))
    await expect(checkPresend({ text: 'Em xin lỗi' })).rejects.toMatchObject({ status: 429, message: 'Hôm nay bạn đã dùng hết lượt AI', retryAfterSeconds: 60 })
  })

  it('DELETE trả 204 không có body: không lỗi', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(deleteDossier('d1')).resolves.toBeUndefined()
    expect(call().method).toBe('DELETE')
  })

  it('429 không có retryAfterSeconds trong body thì đọc header Retry-After', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Hôm nay bạn đã tập hết lượt' }), { status: 429, headers: { 'Retry-After': '120' } }),
    )
    await expect(postRehearsalTurn({ token: 't', memory: [], message: 'a', turnIndex: 0 })).rejects.toMatchObject({
      status: 429,
      message: 'Hôm nay bạn đã tập hết lượt',
      retryAfterSeconds: 120,
    })
  })

  it('503 của nhập ảnh giữ cờ fallback paste', async () => {
    fetchMock.mockResolvedValueOnce(ok({ error: 'Chưa đọc được ảnh', fallback: 'paste' }, 503))
    await expect(importScreenshot({ imageBase64: 'A', mimeType: 'image/png' })).rejects.toMatchObject({ status: 503, fallback: 'paste' })
  })
})
