export type ReasonTone = 'good' | 'neutral' | 'bad' | 'wish'

/** Loại chip theo ký hiệu đầu chuỗi (docs/api-contract.md): ✓ cộng, ~ trung tính, ✗ trừ, 💡 chạm điều thầm mong. */
export function reasonTone(reason: string): ReasonTone {
  const r = reason.trimStart()
  if (r.startsWith('✓')) return 'good'
  if (r.startsWith('✗')) return 'bad'
  if (r.startsWith('💡')) return 'wish'
  return 'neutral'
}
