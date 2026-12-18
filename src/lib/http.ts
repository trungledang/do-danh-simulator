import type { ApiError } from '../../shared/contract'
import { uiText } from '../i18n'
import { ApiRequestError } from './apiError'
import { getActiveUiLang } from './uiLang'

// F67: câu lỗi do máy tự viết (server không trả câu nào) theo ngôn ngữ giao diện; câu của server giữ nguyên văn.
const defaultError = () => uiText(getActiveUiLang()).common.genericError
const networkError = () => uiText(getActiveUiLang()).common.networkError

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/** Giây phải chờ theo header Retry-After (dạng số giây); không có hoặc sai dạng thì undefined. */
function retryAfterOf(res: Response): number | undefined {
  const raw = res.headers.get('Retry-After')
  if (raw === null || !/^\d+$/.test(raw.trim())) return undefined
  return Number(raw.trim())
}

/**
 * Gọi API cùng nguồn. Cookie phiên do trình duyệt tự gửi, FE không đọc và không lưu token.
 * Lỗi luôn là ApiRequestError (mã HTTP, câu tiếng Việt của server, giây phải chờ khi 429)
 * hoặc Error mạng có câu tiếng Việt. 204 trả undefined.
 */
export async function request<T>(url: string, body?: unknown, method: HttpMethod = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error(networkError())
  }
  if (!res.ok) {
    let details: Partial<ApiError> & Record<string, unknown> = {}
    try {
      details = ((await res.json()) ?? {}) as Partial<ApiError>
    } catch {
      // body không phải JSON: dùng message mặc định
    }
    const hasMessage = typeof details.error === 'string' && details.error.trim() !== ''
    const retryAfterSeconds = details.retryAfterSeconds ?? retryAfterOf(res)
    throw new ApiRequestError(res.status, hasMessage ? details.error! : defaultError(), { ...details, retryAfterSeconds })
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
