// W4 (F64): giao diện sáng/tối và kiểu chat. Chỉ đặt thuộc tính trên <html>; màu nằm hết trong token của src/index.css.
import type { GameSettings } from '../../shared/contract'
import { parseSettings } from '../../shared/settings'
import { readLocal } from './localStore'
import { applyUiLang } from './uiLang'

export type ResolvedTheme = 'light' | 'dark'

/** Khoá localStorage của cài đặt trên máy (khách, và bản sao của người đã đăng nhập). */
export const SETTINGS_KEY = 'do-danh:settings'

const DARK_QUERY = '(prefers-color-scheme: dark)'

const prefersDark = (): boolean => window.matchMedia?.(DARK_QUERY).matches ?? false

/** "Theo máy" đi theo hệ điều hành; còn lại là đúng lựa chọn của người chơi. */
export function resolveTheme(theme: GameSettings['theme'], isSystemDark: boolean): ResolvedTheme {
  if (theme === 'system') return isSystemDark ? 'dark' : 'light'
  return theme
}

/**
 * Đặt html[data-theme] và html[data-chat-style]. Thanh địa chỉ trên điện thoại (meta theme-color) lấy đúng màu nền
 * hiện tại từ token, không chép mã màu vào code.
 */
export function applyAppearance({ theme, chatStyle }: Pick<GameSettings, 'theme' | 'chatStyle'>, root: HTMLElement = document.documentElement): ResolvedTheme {
  const resolved = resolveTheme(theme, prefersDark())
  root.dataset.theme = resolved
  root.dataset.chatStyle = chatStyle
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  const surface = getComputedStyle(root).getPropertyValue('--color-surface').trim()
  if (meta && surface) meta.content = surface
  return resolved
}

/** Đọc cài đặt đã lưu trên máy, không ném lỗi. */
export function readSavedSettings(): GameSettings {
  try {
    return parseSettings(JSON.parse(readLocal(SETTINGS_KEY) ?? 'null'))
  } catch {
    return parseSettings(null)
  }
}

/** Gọi trong main.tsx trước lần vẽ đầu, để người chọn Tối không thấy màn sáng loé lên (F67: và `<html lang>` đúng ngay). */
export function applySavedAppearance(): void {
  const saved = readSavedSettings()
  applyAppearance(saved)
  applyUiLang(saved.uiLang)
}

/** Theo dõi đổi sáng/tối của hệ điều hành (chỉ cần khi chọn "Theo máy"). Trả về hàm huỷ. */
export function watchSystemTheme(onChange: () => void): () => void {
  const query = window.matchMedia?.(DARK_QUERY)
  if (!query) return () => {}
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
