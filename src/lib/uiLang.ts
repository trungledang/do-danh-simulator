// W4 (F64): ngôn ngữ giao diện từ cài đặt (uiLang), App cung cấp, component đọc bằng useUiLang().
import { createContext, useContext } from 'react'
import { uiText, type Dictionary, type UiLang } from '../i18n'

export const UiLangContext = createContext<UiLang>('vi')

export const useUiLang = (): UiLang => useContext(UiLangContext)

/** F67: cả từ điển theo ngôn ngữ giao diện hiện tại, cho component chỉ cần chữ. */
export const useDictionary = (): Dictionary => uiText(useContext(UiLangContext))

/**
 * F67: ngôn ngữ giao diện cho code ngoài React (câu lỗi mạng trong src/lib/http.ts, kiểm tra ảnh…), nơi không
 * đọc được context. Cài đặt áp vào đây cùng lúc với `<html lang>`.
 */
let activeUiLang: UiLang = 'vi'

export const getActiveUiLang = (): UiLang => activeUiLang

/** Đặt ngôn ngữ đang dùng và `<html lang>` (trình đọc màn hình đọc đúng giọng, trình duyệt không đề nghị dịch nhầm). */
export function applyUiLang(lang: UiLang, root: HTMLElement = document.documentElement): void {
  activeUiLang = lang
  root.lang = lang
}
