import { fill, uiText, type UiLang } from '../i18n'

const DAY_MS = 24 * 60 * 60 * 1000
const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** "hôm nay", "hôm qua", "3 ngày trước", xa hơn một tuần thì ghi ngày. Tính theo lịch, không theo 24 giờ. */
export function relativeDay(ms: number, now = Date.now(), lang: UiLang = 'vi'): string {
  const text = uiText(lang).account.profile
  const days = Math.round((startOfDay(now) - startOfDay(ms)) / DAY_MS)
  if (days <= 0) return text.today
  if (days === 1) return text.yesterday
  if (days <= 7) return fill(text.daysAgo, { days })
  return new Date(ms).toLocaleDateString(lang === 'en' ? 'en-GB' : 'vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
