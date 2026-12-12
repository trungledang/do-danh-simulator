// Cài đặt game: hàm thuần, dùng cho cả localStorage (khách) lẫn DB (tài khoản).
import type { GameSettings } from './contract'

export const DEFAULT_SETTINGS: GameSettings = {
  isSoundOn: true,
  volume: 60,
  isVibrationOn: true,
  motion: 'system',
  textSize: 'normal',
  difficulty: null,
  replyPace: 'natural',
}

const oneOf = <T>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback)

// Dữ liệu cũ hoặc hỏng: giữ trường hợp lệ, trường sai về mặc định, trường lạ bỏ. Không throw.
export function parseSettings(v: unknown): GameSettings {
  const s = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  const volume = typeof s.volume === 'number' && Number.isFinite(s.volume) ? s.volume : d.volume
  return {
    isSoundOn: oneOf(s.isSoundOn, [true, false], d.isSoundOn),
    volume: Math.round(Math.min(100, Math.max(0, volume))),
    isVibrationOn: oneOf(s.isVibrationOn, [true, false], d.isVibrationOn),
    motion: oneOf(s.motion, ['system', 'reduced'] as const, d.motion),
    textSize: oneOf(s.textSize, ['normal', 'large'] as const, d.textSize),
    difficulty: oneOf(s.difficulty, [null, 'easy', 'medium', 'hard'] as const, d.difficulty),
    replyPace: oneOf(s.replyPace, ['natural', 'fast'] as const, d.replyPace),
  }
}
