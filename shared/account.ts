// Kiểm tra dữ liệu tài khoản: hàm thuần, FE và BE dùng chung để báo cùng một lỗi.
// Trả về câu lỗi tiếng Việt, hoặc null nếu hợp lệ.
import { ACCOUNT, AVATARS, type Avatar } from './contract'

// Email không phân biệt hoa thường khi so trùng và khi đăng nhập.
export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export function emailError(v: unknown): string | null {
  if (typeof v !== 'string' || v.trim() === '') return 'Nhập email của bạn'
  const email = v.trim()
  // Chỉ lọc lỗi gõ rõ ràng; email có thật hay không thì mã xác nhận mới biết.
  if (email.length > ACCOUNT.EMAIL_MAX || !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:".]{2,}$/.test(email))
    return 'Email chưa đúng, ví dụ: ban@example.com'
  return null
}

export function passwordError(v: unknown): string | null {
  if (typeof v !== 'string' || v === '') return 'Nhập mật khẩu'
  if (v.length < ACCOUNT.PASSWORD_MIN) return `Mật khẩu cần ít nhất ${ACCOUNT.PASSWORD_MIN} ký tự`
  if (v.length > ACCOUNT.PASSWORD_MAX) return `Mật khẩu tối đa ${ACCOUNT.PASSWORD_MAX} ký tự`
  return null
}

export function displayNameError(v: unknown): string | null {
  if (typeof v !== 'string' || v.trim() === '') return 'Nhập tên hiển thị'
  if (v.trim().length > ACCOUNT.NAME_MAX) return `Tên tối đa ${ACCOUNT.NAME_MAX} ký tự`
  if (/\p{Cc}|\p{Cf}/u.test(v.trim())) return 'Tên có ký tự không hợp lệ'
  return null
}

export function codeError(v: unknown): string | null {
  return typeof v === 'string' && new RegExp(`^\\d{${ACCOUNT.CODE_LENGTH}}$`).test(v)
    ? null
    : `Nhập đủ ${ACCOUNT.CODE_LENGTH} số`
}

export const isAvatar = (v: unknown): v is Avatar => AVATARS.includes(v as Avatar)
