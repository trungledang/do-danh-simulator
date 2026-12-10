import type { Emotion } from '../../shared/contract'

export interface EmotionStyle {
  emoji: string
  label: string
  /** nền đậm (thanh điểm, nền có chữ trắng) */
  bg: string
  /** nền nhạt (chip, avatar) */
  soft: string
  /** chữ màu cảm xúc trên nền sáng */
  text: string
}

// Class viết đầy đủ để Tailwind quét được (không ghép chuỗi động).
export const EMOTIONS: Record<Emotion, EmotionStyle> = {
  furious: {
    emoji: '😡',
    label: 'Đang điên',
    bg: 'bg-emotion-furious',
    soft: 'bg-emotion-furious-soft',
    text: 'text-emotion-furious',
  },
  angry: {
    emoji: '😤',
    label: 'Đang giận',
    bg: 'bg-emotion-angry',
    soft: 'bg-emotion-angry-soft',
    text: 'text-emotion-angry',
  },
  sulky: {
    emoji: '😒',
    label: 'Đang dỗi',
    bg: 'bg-emotion-sulky',
    soft: 'bg-emotion-sulky-soft',
    text: 'text-emotion-sulky',
  },
  softening: {
    emoji: '🥺',
    label: 'Đang mềm lòng',
    bg: 'bg-emotion-softening',
    soft: 'bg-emotion-softening-soft',
    text: 'text-emotion-softening',
  },
  happy: {
    emoji: '🥰',
    label: 'Vui rồi',
    bg: 'bg-emotion-happy',
    soft: 'bg-emotion-happy-soft',
    text: 'text-emotion-happy',
  },
}

/** Chỉ để chọn màu thanh điểm theo điểm (hiển thị), không phải luật game. */
export function emotionForScore(score: number): Emotion {
  if (score >= 80) return 'happy'
  if (score >= 60) return 'softening'
  if (score >= 40) return 'sulky'
  if (score >= 20) return 'angry'
  return 'furious'
}
