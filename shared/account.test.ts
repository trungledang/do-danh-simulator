import { describe, expect, it } from 'vitest'
import { codeError, displayNameError, emailError, isAvatar, normalizeEmail, passwordError } from './account'

describe('kiểm tra dữ liệu tài khoản', () => {
  it.each(['ban@example.com', ' Ban.Be+game@mail.example.vn '])('email hợp lệ: %s', (e) => expect(emailError(e)).toBeNull())
  it.each(['', 'ban', 'ban@', '@example.com', 'ban@example', 'a b@example.com', 'a@b.com,c@d.com', 'a@b.com\nBcc: x@y.com', `${'a'.repeat(250)}@example.com`, 5, undefined])(
    'email sai: %j',
    (e) => expect(emailError(e)).toEqual(expect.any(String)),
  )
  it('so email không phân biệt hoa thường và khoảng trắng', () => {
    expect(normalizeEmail(' Ban@Example.COM ')).toBe('ban@example.com')
  })
  it('mật khẩu 8..72 ký tự', () => {
    expect(passwordError('a'.repeat(7))).toMatch(/8/)
    expect(passwordError('a'.repeat(8))).toBeNull()
    expect(passwordError('a'.repeat(72))).toBeNull()
    expect(passwordError('a'.repeat(73))).toMatch(/72/)
  })
  it('tên hiển thị 1..20 ký tự, cho tiếng Việt, chặn ký tự ẩn', () => {
    expect(displayNameError('Phở Bò')).toBeNull()
    expect(displayNameError('   ')).toEqual(expect.any(String))
    expect(displayNameError('a'.repeat(21))).toMatch(/20/)
    expect(displayNameError('a\u202eb')).toEqual(expect.any(String))
  })
  it('mã đúng 6 chữ số', () => {
    expect(codeError('012345')).toBeNull()
    for (const c of ['12345', '1234567', '12345a', 123456]) expect(codeError(c)).toEqual(expect.any(String))
  })
  it('avatar phải nằm trong danh sách', () => {
    expect(isAvatar('🍜')).toBe(true)
    expect(isAvatar('<img>')).toBe(false)
  })
})
