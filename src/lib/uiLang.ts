// W4 (F64): ngôn ngữ giao diện từ cài đặt (uiLang), App cung cấp, component đọc bằng useUiLang().
import { createContext, useContext } from 'react'
import type { UiLang } from '../i18n'

export const UiLangContext = createContext<UiLang>('vi')

export const useUiLang = (): UiLang => useContext(UiLangContext)
