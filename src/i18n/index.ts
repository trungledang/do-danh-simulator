import type { ChatLang } from '../../shared/contract'
import type { ReasonCode } from '../../shared/reasonCodes'
import { en } from './en'
import type { Dictionary, UiLang } from './types'
import { vi } from './vi'

export type { Dictionary, UiLang } from './types'
export type { LabDictionary } from './labTypes'

const DICTIONARIES: Readonly<Record<UiLang, Dictionary>> = { vi, en }

export function getDictionary(lang: UiLang): Dictionary {
  return DICTIONARIES[lang]
}

/** Đổi mã lý do (backend) ra nhãn theo ngôn ngữ giao diện; respect đổi nghĩa theo ngôn ngữ cuộc nhắn. */
export function reasonLabel(code: ReasonCode, { uiLang, chatLang }: { uiLang: UiLang; chatLang: ChatLang }): string {
  const d = DICTIONARIES[uiLang]
  if (code === 'RESPECT_HIGH' || code === 'DISRESPECT') return d.respectByChatLang[chatLang][code]
  return d.reasons[code]
}

export function reasonLabels(codes: readonly ReasonCode[], langs: { uiLang: UiLang; chatLang: ChatLang }): string[] {
  return codes.map((c) => reasonLabel(c, langs))
}

/** Thay {tên} trong chuỗi từ điển bằng giá trị. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : match))
}

/** Từ điển của phòng tập theo ngôn ngữ giao diện (W4: component lấy uiLang bằng useUiLang()). */
export const practiceText = (lang: UiLang = 'vi') => DICTIONARIES[lang].practice

/** W4: chữ giao diện chung (màn chat, cài đặt, kho riêng tư) theo ngôn ngữ giao diện. */
export const uiText = (lang: UiLang = 'vi') => DICTIONARIES[lang]
/** Từ điển của phòng phân tích tâm lý (v3.0 W4): thẻ chiêu, phân tích sau trận, sổ tay. */
export const labText = (lang: UiLang = 'vi') => DICTIONARIES[lang].lab

/**
 * F67: tên mỗi ngôn ngữ trong nút chọn ngôn ngữ, viết bằng chính ngôn ngữ đó (ai lỡ chọn nhầm vẫn đọc được để
 * đổi lại). Không nằm trong từ điển vì không đổi theo ngôn ngữ giao diện; phần tử hiển thị gắn `lang` tương ứng.
 */
export const UI_LANG_NAMES: Readonly<Record<UiLang, string>> = { vi: 'Tiếng Việt', en: 'English' }
