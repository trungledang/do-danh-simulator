import type { LabDictionary } from '../i18n'
import { errorMessage, hasStatus } from './apiError'

/** Câu báo lỗi khi lưu vào sổ tay: 409 = sổ tay đầy, 401 = hết phiên đăng nhập, còn lại giữ câu của server. */
export function noteErrorMessage(err: unknown, text: LabDictionary['common']): string {
  if (hasStatus(err, 409)) return text.notebookFull
  if (hasStatus(err, 401)) return text.sessionExpired
  return errorMessage(err)
}
