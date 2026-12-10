import type {
  ApiError,
  HintRequest,
  HintResponse,
  Scenario,
  TurnRequest,
  TurnResponse,
} from '../../shared/contract'

const DEFAULT_ERROR = 'Có lỗi xảy ra, thử lại nhé.'
const NETWORK_ERROR = 'Không kết nối được máy chủ, kiểm tra mạng rồi thử lại nhé.'

async function request<T>(url: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error(NETWORK_ERROR)
  }
  if (!res.ok) {
    let message = DEFAULT_ERROR
    try {
      const data = (await res.json()) as Partial<ApiError>
      if (typeof data.error === 'string' && data.error.trim()) message = data.error
    } catch {
      // body không phải JSON: giữ message mặc định
    }
    throw new Error(message)
  }
  return (await res.json()) as T
}

export const getScenarios = () => request<Scenario[]>('/api/scenarios')
export const postTurn = (req: TurnRequest) => request<TurnResponse>('/api/turn', req)
export const postHint = (req: HintRequest) => request<HintResponse>('/api/hint', req)
