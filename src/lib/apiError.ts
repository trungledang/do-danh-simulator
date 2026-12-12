import type { ApiError } from '../../shared/contract'

/** Lỗi server trả về, kèm mã HTTP để màn hình biết nên làm gì tiếp. */
export class ApiRequestError extends Error {
  status: number
  field?: ApiError['field']
  retryAfterSeconds?: number

  constructor(status: number, message: string, details: Partial<ApiError> = {}) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.field = details.field
    this.retryAfterSeconds = details.retryAfterSeconds
  }
}

export const hasStatus = (err: unknown, ...statuses: number[]): err is ApiRequestError =>
  err instanceof ApiRequestError && statuses.includes(err.status)

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Có lỗi xảy ra, thử lại nhé.')
