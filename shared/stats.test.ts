import { describe, expect, it } from 'vitest'
import type { FinishedGame } from './contract'
import { computeStats, getEarnedBadges } from './stats'

const IDS = ['me', 'thay', 'linh']
const game = (o: Partial<FinishedGame> = {}): FinishedGame => ({
  scenarioId: 'me',
  difficulty: 'medium',
  status: 'won',
  score: 100,
  turnsUsed: 6,
  hintsUsed: 1,
  hasGuessedWish: false,
  endedAt: 0,
  ...o,
})
const won = game()
const lost = game({ status: 'lost', score: 0, turnsUsed: 2 })

describe('thống kê', () => {
  it('chưa có ván nào: toàn 0, kỷ lục là null', () => {
    expect(computeStats([], IDS)).toMatchObject({ played: 0, won: 0, currentStreak: 0, bestStreak: 0, fastestWinTurns: null })
  })

  it('chuỗi thắng: thua thì về 0, giữ chuỗi dài nhất', () => {
    expect(computeStats([won, won, won, lost, won], IDS)).toMatchObject({ played: 5, won: 4, currentStreak: 1, bestStreak: 3 })
    expect(computeStats([won, lost], IDS)).toMatchObject({ currentStreak: 0, bestStreak: 1 })
  })

  it('thắng nhanh nhất không tính ván thua; tiến độ theo từng nhân vật', () => {
    const stats = computeStats([lost, game({ turnsUsed: 5 }), game({ scenarioId: 'thay', turnsUsed: 8 })], IDS)
    expect(stats.fastestWinTurns).toBe(5)
    expect(stats.characters).toEqual([
      { scenarioId: 'me', played: 2, won: 1, fastestWinTurns: 5 },
      { scenarioId: 'thay', played: 1, won: 1, fastestWinTurns: 8 },
      { scenarioId: 'linh', played: 0, won: 0, fastestWinTurns: null },
    ])
  })
})

describe('huy hiệu ở đúng biên', () => {
  const earned = (...games: FinishedGame[]) => getEarnedBadges(games, IDS)

  it('chưa chơi thì chưa có gì', () => expect(earned()).toEqual([]))
  it('thắng thường', () => expect(earned(won)).toEqual(['firstWin']))
  it('Thánh dỗ: 4 lượt được, 5 lượt không, thua nhanh không', () => {
    expect(earned(game({ turnsUsed: 4 }))).toContain('fastWin')
    expect(earned(game({ turnsUsed: 5 }))).not.toContain('fastWin')
    expect(earned(lost)).toEqual([])
  })
  it('Đọc vị: thua mà nói trúng vẫn được', () =>
    expect(earned({ ...lost, hasGuessedWish: true })).toEqual(['mindReader']))
  it('Tự lực: phải thắng', () => {
    expect(earned(game({ hintsUsed: 0 }))).toContain('soloWin')
    expect(earned({ ...lost, hintsUsed: 0 })).toEqual([])
  })
  it('Cả xóm: đủ mọi nhân vật, thắng một người nhiều lần không tính', () => {
    expect(earned(won, won, game({ scenarioId: 'thay' }))).not.toContain('wonEveryone')
    expect(earned(won, game({ scenarioId: 'thay' }), game({ scenarioId: 'linh' }))).toContain('wonEveryone')
  })
  it('Chuyên gia bị block: 9 chưa, 10 được', () => {
    expect(earned(...Array<FinishedGame>(9).fill(lost))).toEqual([])
    expect(earned(...Array<FinishedGame>(10).fill(lost))).toEqual(['blockedExpert'])
  })
})
