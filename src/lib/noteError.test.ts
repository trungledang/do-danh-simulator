import { describe, expect, it } from 'vitest'
import { labText } from '../i18n'
import { ApiRequestError } from './apiError'
import { noteErrorMessage } from './noteError'

describe('noteErrorMessage', () => {
  const text = labText('vi').common
  it('409 là sổ tay đầy, 401 là hết phiên, lỗi khác giữ câu của server', () => {
    expect(noteErrorMessage(new ApiRequestError(409, 'x'), text)).toBe(text.notebookFull)
    expect(noteErrorMessage(new ApiRequestError(401, 'x'), text)).toBe(text.sessionExpired)
    expect(noteErrorMessage(new ApiRequestError(429, 'Bạn thao tác nhanh quá'), text)).toBe('Bạn thao tác nhanh quá')
  })
})
