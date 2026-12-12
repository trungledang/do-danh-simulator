// Âm thanh và rung khi chơi. Âm tạo bằng Web Audio có sẵn: không tải file, không thêm thư viện.
import type { GameSettings } from '../../shared/contract'
import { DEFAULT_SETTINGS } from '../../shared/settings'

export type Effect = 'send' | 'gain' | 'loss' | 'won' | 'lost'

interface Note {
  frequency: number
  /** giây, tính từ lúc bắt đầu */
  at: number
  duration: number
}

// Vui thì đi lên, buồn thì đi xuống
const MELODIES: Record<Effect, Note[]> = {
  send: [{ frequency: 660, at: 0, duration: 0.06 }],
  gain: [
    { frequency: 587, at: 0, duration: 0.1 },
    { frequency: 880, at: 0.09, duration: 0.16 },
  ],
  loss: [
    { frequency: 311, at: 0, duration: 0.12 },
    { frequency: 233, at: 0.11, duration: 0.2 },
  ],
  won: [
    { frequency: 523, at: 0, duration: 0.14 },
    { frequency: 659, at: 0.13, duration: 0.14 },
    { frequency: 784, at: 0.26, duration: 0.14 },
    { frequency: 1047, at: 0.39, duration: 0.4 },
  ],
  lost: [
    { frequency: 392, at: 0, duration: 0.2 },
    { frequency: 330, at: 0.2, duration: 0.2 },
    { frequency: 262, at: 0.4, duration: 0.45 },
  ],
}

const VIBRATIONS: Partial<Record<Effect, number[]>> = { loss: [40], won: [40, 60, 40, 60, 80], lost: [160] }
const MAX_GAIN = 0.25

type FeedbackSettings = Pick<GameSettings, 'isSoundOn' | 'volume' | 'isVibrationOn'>
let current: FeedbackSettings = DEFAULT_SETTINGS
let audio: AudioContext | null = null

export function configureFeedback(settings: FeedbackSettings): void {
  current = settings
}

/** Trình duyệt máy tính cũng có navigator.vibrate nhưng không rung, nên xét thêm màn cảm ứng. */
export const canVibrate = () =>
  typeof navigator.vibrate === 'function' && (window.matchMedia?.('(pointer: coarse)').matches ?? false)

export function playEffect(effect: Effect): void {
  if (current.isVibrationOn && canVibrate()) {
    const pattern = VIBRATIONS[effect]
    if (pattern) navigator.vibrate(pattern)
  }
  if (!current.isSoundOn || current.volume === 0) return
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => {}) // trình duyệt chặn tiếng cho tới khi người chơi bấm gì đó
    for (const note of MELODIES[effect]) playNote(audio, note)
  } catch {
    // máy không phát được tiếng thì chơi im lặng
  }
}

function playNote(ctx: AudioContext, { frequency, at, duration }: Note): void {
  const start = ctx.currentTime + at
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.value = frequency
  // Bình phương vì tai nghe độ to không theo đường thẳng; tắt dần để không có tiếng "bụp"
  gain.gain.setValueAtTime(MAX_GAIN * (current.volume / 100) ** 2, start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(start)
  oscillator.stop(start + duration)
}
