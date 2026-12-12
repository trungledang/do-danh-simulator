const DAY_MS = 24 * 60 * 60 * 1000
const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** "hôm nay", "hôm qua", "3 ngày trước", xa hơn một tuần thì ghi ngày. Tính theo lịch, không theo 24 giờ. */
export function relativeDay(ms: number, now = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(ms)) / DAY_MS)
  if (days <= 0) return 'hôm nay'
  if (days === 1) return 'hôm qua'
  if (days <= 7) return `${days} ngày trước`
  return new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
