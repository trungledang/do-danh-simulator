// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../shared/settings'
import { uiText } from '../i18n'
import { errorMessage } from './apiError'
import { applyAppearance, applySavedAppearance, resolveTheme, SETTINGS_KEY, watchSystemTheme } from './theme'
import { getActiveUiLang } from './uiLang'

/** matchMedia giả: jsdom không có; `isDark` đổi được giữa chừng để thử "Theo máy". */
function fakeMatchMedia(isDark: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    get matches() {
      return isDark
    },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }
  vi.stubGlobal('matchMedia', () => query)
  return {
    setDark(next: boolean) {
      isDark = next
      listeners.forEach((fn) => fn())
    },
    listenerCount: () => listeners.size,
  }
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.chatStyle
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('resolveTheme', () => {
  it('Sáng, Tối giữ nguyên; Theo máy đi theo hệ điều hành', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})

describe('applyAppearance', () => {
  it('đặt data-theme và data-chat-style trên <html>', () => {
    fakeMatchMedia(false)
    applyAppearance({ theme: 'dark', chatStyle: 'zalo' })
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.dataset.chatStyle).toBe('zalo')
  })

  it('Theo máy: máy đang tối thì là tối', () => {
    fakeMatchMedia(true)
    expect(applyAppearance({ theme: 'system', chatStyle: 'warm' })).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('trình duyệt không có matchMedia thì Theo máy là sáng, không lỗi', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(applyAppearance({ theme: 'system', chatStyle: 'warm' })).toBe('light')
  })
})

describe('applySavedAppearance (chạy trước lần vẽ đầu)', () => {
  it('đọc cài đặt đã lưu trên máy: người chọn Tối mở app là tối ngay', () => {
    fakeMatchMedia(false)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, theme: 'dark', chatStyle: 'zalo' }))
    applySavedAppearance()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.dataset.chatStyle).toBe('zalo')
  })

  it('F67: ngôn ngữ giao diện đã lưu đặt <html lang> trước lần vẽ đầu, lỗi mạng cũng theo đó', () => {
    fakeMatchMedia(false)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, uiLang: 'en' }))
    applySavedAppearance()
    expect(document.documentElement.lang).toBe('en')
    expect(getActiveUiLang()).toBe('en')
    expect(errorMessage('không phải Error')).toBe(uiText('en').common.genericError)
  })

  it('chưa lưu gì hoặc dữ liệu hỏng thì dùng mặc định (Theo máy, kiểu ấm)', () => {
    fakeMatchMedia(false)
    localStorage.setItem(SETTINGS_KEY, '{hỏng')
    applySavedAppearance()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.documentElement.dataset.chatStyle).toBe('warm')
  })
})

describe('watchSystemTheme', () => {
  it('báo khi hệ điều hành đổi sáng/tối, huỷ thì thôi nghe', () => {
    const media = fakeMatchMedia(false)
    const onChange = vi.fn()
    const stop = watchSystemTheme(onChange)
    media.setDark(true)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
    expect(media.listenerCount()).toBe(0)
  })
})
