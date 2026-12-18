import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Scenario, TurnRequest } from '../../shared/contract'
import { getScenarios, postHint, postTurn } from './api'

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)
afterEach(() => fetchMock.mockReset())

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
const fail = (status: number, body?: unknown) =>
  new Response(body === undefined ? 'oops' : JSON.stringify(body), { status })

const scenario: Scenario = {
  id: 's1',
  title: 'T',
  emoji: '🙂',
  partnerName: 'Linh',
  persona: 'p',
  situation: 's',
  opening: 'o',
}

describe('api client', () => {
  it('getScenarios gọi GET /api/scenarios và trả mảng', async () => {
    fetchMock.mockResolvedValueOnce(ok([scenario]))
    await expect(getScenarios()).resolves.toEqual([scenario])
    expect(fetchMock).toHaveBeenCalledWith('/api/scenarios', expect.anything())
  })

  it('getScenarios("en") gọi GET /api/scenarios?lang=en, getScenarios("vi") giữ địa chỉ cũ', async () => {
    fetchMock.mockImplementation(async () => ok([scenario])) // mỗi lần một Response mới (body chỉ đọc được một lần)
    await getScenarios('en')
    expect(fetchMock).toHaveBeenLastCalledWith('/api/scenarios?lang=en', expect.anything())
    await getScenarios('vi')
    expect(fetchMock).toHaveBeenLastCalledWith('/api/scenarios', expect.anything())
  })

  it('postTurn gửi JSON POST /api/turn', async () => {
    const req: TurnRequest = { scenarioId: 's1', history: [], message: 'xin lỗi', score: 30 }
    const res = { reply: 'ừ', delta: 5, emotion: 'sulky', score: 35, status: 'playing' }
    fetchMock.mockResolvedValueOnce(ok(res))
    await expect(postTurn(req)).resolves.toEqual(res)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/turn')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual(req)
  })

  it('postHint gửi POST /api/hint', async () => {
    fetchMock.mockResolvedValueOnce(ok({ suggestion: 'a', why: 'b' }))
    await expect(postHint({ scenarioId: 's1', history: [], score: 30 })).resolves.toEqual({
      suggestion: 'a',
      why: 'b',
    })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hint')
  })

  it('res không ok: ném Error với message tiếng Việt từ server', async () => {
    fetchMock.mockResolvedValueOnce(fail(502, { error: 'AI đang bận' }))
    await expect(getScenarios()).rejects.toThrow('AI đang bận')
  })

  it('lỗi từ server giữ lại mã HTTP, ô sai và thời gian phải chờ', async () => {
    fetchMock.mockResolvedValueOnce(fail(429, { error: 'Chờ chút', field: 'email', retryAfterSeconds: 12 }))
    await expect(getScenarios()).rejects.toMatchObject({ status: 429, field: 'email', retryAfterSeconds: 12 })
  })

  it('res không ok và body không phải JSON: message mặc định tiếng Việt', async () => {
    fetchMock.mockResolvedValueOnce(fail(500))
    await expect(getScenarios()).rejects.toThrow(/thử lại/i)
  })

  it('lỗi mạng: message tiếng Việt', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(getScenarios()).rejects.toThrow(/kết nối/i)
  })
})
