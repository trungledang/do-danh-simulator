import { describe, expect, it } from 'vitest'
import { codeError, displayNameError, emailError, passwordError } from '../../shared/account'
import { codeErrorText, displayNameErrorText, emailErrorText, passwordErrorText } from './accountErrors'

const emails = ['', '   ', 'abc', 'a@b', 'ban@example.com']
const passwords = ['', 'ngan', 'x'.repeat(8), 'x'.repeat(500)]
const names = ['', '  ', 'Lan', 'x'.repeat(200), 'a\u0007b']
const codes = ['', '12345', '123456', '12a456']

describe('accountErrors (F67)', () => {
  it('tiếng Việt: trùng y câu của shared/account (server dùng chung)', () => {
    for (const v of emails) expect(emailErrorText(v, 'vi')).toBe(emailError(v))
    for (const v of passwords) expect(passwordErrorText(v, 'vi')).toBe(passwordError(v))
    for (const v of names) expect(displayNameErrorText(v, 'vi')).toBe(displayNameError(v))
    for (const v of codes) expect(codeErrorText(v, 'vi')).toBe(codeError(v))
  })

  it('tiếng Anh: cùng luật (lỗi ở đúng chỗ), câu tiếng Anh', () => {
    for (const v of emails) expect(emailErrorText(v, 'en') === null).toBe(emailError(v) === null)
    for (const v of passwords) expect(passwordErrorText(v, 'en') === null).toBe(passwordError(v) === null)
    for (const v of names) expect(displayNameErrorText(v, 'en') === null).toBe(displayNameError(v) === null)
    expect(emailErrorText('', 'en')).toBe('Enter your email')
    expect(passwordErrorText('ngan', 'en')).toMatch(/^Password needs at least \d+ characters$/)
    expect(codeErrorText('12', 'en')).toBe('Enter all 6 digits')
  })
})
