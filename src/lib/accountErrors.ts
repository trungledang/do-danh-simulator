import { displayNameError, emailError, passwordError } from '../../shared/account'
import { ACCOUNT } from '../../shared/contract'
import { fill, uiText, type UiLang } from '../i18n'

// F67: kiểm tra ô tài khoản ở máy theo ngôn ngữ giao diện. Luật vẫn là shared/account.ts (server dùng chung,
// trả câu tiếng Việt); ở đây chỉ chọn câu tương ứng trong từ điển, nên hai bên không lệch nhau về luật.

const errors = (lang: UiLang) => uiText(lang).account.auth.errors

export function emailErrorText(value: string, lang: UiLang): string | null {
  if (!emailError(value)) return null
  return value.trim() === '' ? errors(lang).emailEmpty : errors(lang).emailInvalid
}

export function passwordErrorText(value: string, lang: UiLang): string | null {
  if (!passwordError(value)) return null
  if (value === '') return errors(lang).passwordEmpty
  if (value.length < ACCOUNT.PASSWORD_MIN) return fill(errors(lang).passwordShort, { min: ACCOUNT.PASSWORD_MIN })
  return fill(errors(lang).passwordLong, { max: ACCOUNT.PASSWORD_MAX })
}

export function displayNameErrorText(value: string, lang: UiLang): string | null {
  if (!displayNameError(value)) return null
  if (value.trim() === '') return errors(lang).nameEmpty
  if (value.trim().length > ACCOUNT.NAME_MAX) return fill(errors(lang).nameLong, { max: ACCOUNT.NAME_MAX })
  return errors(lang).nameInvalid
}

/** Mã xác nhận: đúng ACCOUNT.CODE_LENGTH chữ số. */
export function codeErrorText(value: string, lang: UiLang): string | null {
  return new RegExp(`^\\d{${ACCOUNT.CODE_LENGTH}}$`).test(value) ? null : fill(errors(lang).code, { length: ACCOUNT.CODE_LENGTH })
}
