// Thống kê và huy hiệu: hàm thuần, tính từ các ván đã kết thúc. Không lưu riêng nên không bao giờ lệch.
import type { BadgeId, CharacterProgress, FinishedGame, PlayerStats } from './contract'

export const FAST_WIN_TURNS = 4
export const LOSSES_FOR_EXPERT = 10

export interface BadgeRule {
  id: BadgeId
  emoji: string
  name: string
  howTo: string
  /** wonEveryone cần biết danh sách nhân vật hiện có */
  isEarned: (games: FinishedGame[], scenarioIds: string[]) => boolean
}

const wins = (games: FinishedGame[]) => games.filter((g) => g.status === 'won')

export const BADGES: BadgeRule[] = [
  {
    id: 'firstWin',
    emoji: '🌱',
    name: 'Lần đầu được tha',
    howTo: 'Thắng 1 ván',
    isEarned: (games) => wins(games).length >= 1,
  },
  {
    id: 'fastWin',
    emoji: '👑',
    name: 'Thánh dỗ',
    howTo: `Thắng trong ${FAST_WIN_TURNS} lượt trở xuống`,
    isEarned: (games) => wins(games).some((g) => g.turnsUsed <= FAST_WIN_TURNS),
  },
  {
    id: 'mindReader',
    emoji: '💡',
    name: 'Đọc vị',
    howTo: 'Nói trúng điều nhân vật thầm mong',
    isEarned: (games) => games.some((g) => g.hasGuessedWish),
  },
  {
    id: 'soloWin',
    emoji: '💪',
    name: 'Tự lực',
    howTo: 'Thắng mà không hỏi Quân sư',
    isEarned: (games) => wins(games).some((g) => g.hintsUsed === 0),
  },
  {
    id: 'wonEveryone',
    emoji: '🏘️',
    name: 'Cả xóm tha thứ',
    howTo: 'Dỗ thành công mọi nhân vật',
    isEarned: (games, scenarioIds) => {
      const wonIds = new Set(wins(games).map((g) => g.scenarioId))
      return scenarioIds.length > 0 && scenarioIds.every((id) => wonIds.has(id))
    },
  },
  {
    id: 'blockedExpert',
    emoji: '🚫',
    name: 'Chuyên gia bị block',
    howTo: `Thua ${LOSSES_FOR_EXPERT} ván`,
    isEarned: (games) => games.filter((g) => g.status === 'lost').length >= LOSSES_FOR_EXPERT,
  },
]

export const getEarnedBadges = (games: FinishedGame[], scenarioIds: string[]): BadgeId[] =>
  BADGES.filter((b) => b.isEarned(games, scenarioIds)).map((b) => b.id)

/** games theo thứ tự kết thúc, cũ nhất trước */
export function computeStats(games: FinishedGame[], scenarioIds: string[]): PlayerStats {
  let currentStreak = 0
  let bestStreak = 0
  for (const g of games) {
    currentStreak = g.status === 'won' ? currentStreak + 1 : 0
    bestStreak = Math.max(bestStreak, currentStreak)
  }
  const fewestTurns = (list: FinishedGame[]) => (list.length > 0 ? Math.min(...list.map((g) => g.turnsUsed)) : null)
  const characters = scenarioIds.map((scenarioId): CharacterProgress => {
    const played = games.filter((g) => g.scenarioId === scenarioId)
    return { scenarioId, played: played.length, won: wins(played).length, fastestWinTurns: fewestTurns(wins(played)) }
  })
  return {
    played: games.length,
    won: wins(games).length,
    currentStreak,
    bestStreak,
    fastestWinTurns: fewestTurns(wins(games)),
    characters,
  }
}
