import type { ApiError } from '../../shared/contract'
import { uiText } from '../i18n'
import { getActiveUiLang } from './uiLang'

/** Lỗi server trả về, kèm mã HTTP để màn hình biết nên làm gì tiếp. */
export class ApiRequestError extends Error {
  status: number
  field?: ApiError['field']
  retryAfterSeconds?: number
  /** 503 của nhập ảnh: server gợi ý dán chữ thay ảnh (ImportUnavailableError). Thêm v3.0 W2. */
  fallback?: 'paste'

  constructor(status: number, message: string, details: Partial<ApiError> & { fallback?: unknown } = {}) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.field = details.field
    this.retryAfterSeconds = details.retryAfterSeconds
    if (details.fallback === 'paste') this.fallback = 'paste'
  }
}

export const hasStatus = (err: unknown, ...statuses: number[]): err is ApiRequestError =>
  err instanceof ApiRequestError && statuses.includes(err.status)

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : uiText(getActiveUiLang()).common.genericError)
