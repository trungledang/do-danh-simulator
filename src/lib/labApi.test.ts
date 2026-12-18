import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NoteInput } from '../../shared/contract'
import { ApiRequestError } from './apiError'
import { createNote, deleteNote, getAutopsy, listNotes, updateNote } from './labApi'

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)
afterEach(() => fetchMock.mockReset())

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const call = (i = 0) => {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit]
  return { url, method: init.method, body: init.body ? JSON.parse(init.body as string) : undefined }
}

const note: NoteInput = { kind: 'phrase', title: 'Nhận lỗi', content: 'Em sai rồi.', tags: ['lewicki'], dossierId: null }

describe('labApi', () => {
  it('phân tích sau trận: POST /api/rehearsal/autopsy với nguyên body', async () => {
    const res = { turns: [], keyLesson: 'k', isPartial: false }
    fetchMock.mockResolvedValue(ok(res))
    const body = { turns: [{ text: 'thôi mà', reasonCodes: ['MINIMIZE' as const], delta: -5 }], partnerName: 'Lan', goalType: 'apology' as const }
    await expect(getAutopsy(body)).resolves.toEqual(res)
    expect(call()).toEqual({ url: '/api/rehearsal/autopsy', method: 'POST', body })
  })

  it('sổ tay: đúng đường dẫn và method cho GET, POST, PUT, DELETE', async () => {
    fetchMock.mockImplementation(async () => ok({ notes: [] }))
    await listNotes()
    await listNotes('d 1/x')
    await createNote(note)
    await updateNote('n/1', note)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(deleteNote('n1')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls.map((_, i) => [call(i).url, call(i).method])).toEqual([
      ['/api/notes', 'GET'],
      ['/api/notes?dossierId=d%201%2Fx', 'GET'],
      ['/api/notes', 'POST'],
      ['/api/notes/n%2F1', 'PUT'],
      ['/api/notes/n1', 'DELETE'],
    ])
    expect(call(2).body).toEqual(note)
  })

  it('409 sổ tay đầy và 429 hết lượt: lỗi giữ mã HTTP, câu của server và giây chờ', async () => {
    fetchMock.mockResolvedValueOnce(ok({ error: 'Sổ tay đã đủ 200 ghi chú' }, 409))
    const full = await createNote(note).catch((e: unknown) => e)
    expect(full).toBeInstanceOf(ApiRequestError)
    expect(full).toMatchObject({ status: 409, message: 'Sổ tay đã đủ 200 ghi chú' })

    fetchMock.mockResolvedValueOnce(ok({ error: 'Hết lượt', retryAfterSeconds: 30 }, 429))
    await expect(getAutopsy({ sessionId: 's1' })).rejects.toMatchObject({ status: 429, retryAfterSeconds: 30 })
  })
})
