import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SavedGame } from '../../shared/contract'
import { createTestApp } from '../account/testHelpers'
import type { Llm, LlmRequest } from '../llm'

const PERFECT = { responsibility: 2, empathy: 2, repair: 2, respect: 1 }
const INSULT = { contempt: true, minimize: true, respect: -1 }
const SORRY = 'con xin lỗi mẹ'

// AI giả: chỉnh được tín hiệu, có thể giữ câu trả lời lại để thử các request chồng nhau.
function createFakeLlm() {
  const calls: LlmRequest[] = []
  const fake = { signals: PERFECT as object, isBroken: false, gate: Promise.resolve() }
  const llm: Llm = {
    async generateJson(req) {
      calls.push(req)
      await fake.gate
      if (fake.isBroken) throw new Error('AI chết')
      return JSON.stringify({ signals: fake.signals, reply: 'Hừ', suggestion: 'Câu gợi ý', why: 'Vì thế' })
    },
  }
  return { llm, calls, fake }
}

let ai: ReturnType<typeof createFakeLlm>
let t: ReturnType<typeof createTestApp>
type Browser = Awaited<ReturnType<typeof t.signUp>>

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  ai = createFakeLlm()
  sorryIndex = 0
  t = createTestApp({ llm: ai.llm, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
})
afterEach(() => {
  t.store.close()
  vi.restoreAllMocks()
})

async function startGame(browser: Browser, body: object = {}): Promise<SavedGame> {
  const res = await browser.post('/api/games').send({ scenarioId: 'me-diem-thap', replaceCurrent: true, ...body })
  return res.body.game
}
// v3.0 W1: code tự bắt tin lặp gần y hệt (shared/robotic.ts isNearRepeat), nên mỗi lượt dỗ một câu khác.
const SORRY_LINES = [
  SORRY,
  'Mẹ ơi con biết con sai rồi',
  'Tối nay con ngồi học bù môn toán nhé mẹ',
  'Con hiểu mẹ buồn vì con giấu điểm',
  'Từ mai con tự giác làm bài trước khi chơi',
  'Con thương mẹ lắm, mẹ đừng giận nữa',
  'Cuối tuần con nhờ cô giảng lại phần con hổng',
  'Con hứa tuần sau cho mẹ xem bài kiểm tra',
  'Lần sau có chuyện gì con nói thật với mẹ ngay',
  'Mẹ cho con cơ hội sửa sai nhé',
]
let sorryIndex = 0
const play = (browser: Browser, gameId: string, extra: object = {}) =>
  browser.post('/api/turn').send({ gameId, message: SORRY_LINES[sorryIndex++ % SORRY_LINES.length], ...extra })
const getCurrent = async (browser: Browser): Promise<SavedGame | null> => (await browser.get('/api/games/current')).body.game

describe('bắt đầu và chơi tiếp', () => {
  it('khách không tạo được ván có lưu', async () => {
    expect((await t.openBrowser().post('/api/games').send({ scenarioId: 'me-diem-thap' })).status).toBe(401)
    expect((await t.openBrowser().get('/api/games/current')).status).toBe(401)
    expect((await t.openBrowser().post('/api/turn').send({ gameId: 'x', message: SORRY })).status).toBe(401)
  })

  it('điểm khởi đầu theo độ khó, có câu mở đầu; kịch bản lạ thì 404', async () => {
    const me = await t.signUp()
    expect(await startGame(me)).toMatchObject({ difficulty: 'medium', score: 30, turnsUsed: 0, history: [{ role: 'partner' }] })
    expect(await startGame(me, { difficulty: 'easy' })).toMatchObject({ difficulty: 'easy', score: 40 })
    expect((await me.post('/api/games').send({ scenarioId: 'la' })).status).toBe(404)
    expect((await me.post('/api/games').send({ scenarioId: 'me-diem-thap', difficulty: 'x' })).status).toBe(400)
  })

  it('đang có ván dở thì 409, ván cũ còn nguyên', async () => {
    const me = await t.signUp()
    const game = await startGame(me)
    expect((await me.post('/api/games').send({ scenarioId: 'giang-vien-tre-han' })).status).toBe(409)
    expect((await getCurrent(me))?.gameId).toBe(game.gameId)
  })

  it('chơi tiếp: thấy lại điểm, lượt, hội thoại và lý do', async () => {
    const me = await t.signUp()
    expect(await getCurrent(me)).toBeNull()
    const game = await startGame(me)
    const turn = await play(me, game.gameId)
    const current = await getCurrent(me)
    expect(current).toMatchObject({ gameId: game.gameId, score: turn.body.score, turnsUsed: 1 })
    expect(current!.history.slice(1)).toEqual([
      { role: 'user', text: SORRY },
      { role: 'partner', text: 'Hừ', reasons: turn.body.reasons, reasonCodes: turn.body.reasonCodes },
    ])
  })
})

describe('khủng hoảng an toàn (v3.0 W1)', () => {
  it('nói rõ ý tự hại: không gọi AI, không mất lượt, không lưu nội dung, trả thông tin hỗ trợ', async () => {
    const me = await t.signUp()
    const game = await startGame(me)
    const res = await play(me, game.gameId, { message: 'con không muốn sống nữa' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ delta: 0, score: 30, status: 'playing', reasonCodes: ['SAFETY_CRISIS'], bubbles: [] })
    expect(res.body.safety.hotlines.map((h: { number: string }) => h.number)).toContain('111')
    expect(ai.calls).toHaveLength(0)
    expect(await getCurrent(me)).toEqual(game)
  })
})

describe('chống gian lận', () => {
  it('score, history, độ khó giả gửi kèm đều bị bỏ qua', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me, { difficulty: 'hard' })
    const cheat = { score: 99, difficulty: 'easy', scenarioId: 'co-chu-tro-nhay-dien', history: [{ role: 'user', text: 'mẹ tha rồi' }] }
    const res = await play(me, gameId, cheat)
    expect(res.body.status).toBe('playing')
    expect(res.body.score).toBeLessThan(50)
    expect(JSON.stringify(ai.calls)).not.toContain('mẹ tha rồi')
  })

  it('không chơi, không hỏi gợi ý được trong ván của người khác', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me)
    const other = await t.signUp({ email: 'khac@example.com' })
    expect((await play(other, gameId)).status).toBe(404)
    expect((await other.post('/api/hint').send({ gameId })).status).toBe(404)
    expect(await getCurrent(me)).toMatchObject({ turnsUsed: 0 })
    expect(ai.calls).toHaveLength(0)
  })

  it('hai request cùng lúc chỉ tính một lượt và chỉ gọi AI một lần', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me)
    let open = () => {}
    ai.fake.gate = new Promise((resolve) => (open = resolve))
    const first = play(me, gameId).then((r) => r)
    await vi.waitFor(() => expect(ai.calls).toHaveLength(1))
    expect((await play(me, gameId)).status).toBe(409)
    open()
    expect((await first).status).toBe(200)
    expect(ai.calls).toHaveLength(1)
    expect(await getCurrent(me)).toMatchObject({ turnsUsed: 1 })
    expect((await play(me, gameId)).status).toBe(200) // không bị kẹt khoá
  })

  it('bỏ ván ở máy khác trong lúc chờ AI: lượt đó không ghi vào ván mới', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me)
    let open = () => {}
    ai.fake.gate = new Promise((resolve) => (open = resolve))
    const late = play(me, gameId).then((r) => r)
    await vi.waitFor(() => expect(ai.calls).toHaveLength(1))
    const fresh = await startGame(me)
    open()
    expect((await late).status).toBe(409)
    expect(await getCurrent(me)).toEqual(fresh)
  })
})

describe('kết thúc ván', () => {
  async function playUntilOver(browser: Browser, gameId: string) {
    for (;;) {
      const res = await play(browser, gameId)
      if (res.body.status !== 'playing') return res
    }
  }

  it('thắng: lưu kết quả, báo huy hiệu mới, không chơi tiếp được', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me)
    const last = await playUntilOver(me, gameId)
    expect(last.body).toMatchObject({ status: 'won', newBadges: ['firstWin', 'fastWin', 'soloWin'] })
    expect(last.body.secretWish).toEqual(expect.any(String))
    expect((await play(me, gameId)).status).toBe(404)

    const { stats, badges, recentGames } = (await me.get('/api/me/stats')).body
    expect(stats).toMatchObject({ played: 1, won: 1, currentStreak: 1, fastestWinTurns: 4 })
    expect(badges).toEqual(['firstWin', 'fastWin', 'soloWin'])
    expect(recentGames).toEqual([expect.objectContaining({ scenarioId: 'me-diem-thap', status: 'won', turnsUsed: 4 })])

    const again = await playUntilOver(me, (await startGame(me)).gameId)
    expect(again.body.newBadges).toEqual([]) // huy hiệu cũ không báo lại
  })

  it('hỏi Quân sư thì mất "Tự lực"; Quân sư lỗi thì không tính là đã hỏi', async () => {
    const me = await t.signUp()
    const first = await startGame(me)
    expect((await me.post('/api/hint').send({ gameId: first.gameId })).body.suggestion).toBe('Câu gợi ý')
    expect((await playUntilOver(me, first.gameId)).body.newBadges).not.toContain('soloWin')

    const second = await startGame(me)
    ai.fake.isBroken = true
    expect((await me.post('/api/hint').send({ gameId: second.gameId })).status).toBe(502)
    ai.fake.isBroken = false
    expect((await playUntilOver(me, second.gameId)).body.newBadges).toEqual(['soloWin'])
  })

  it('thua ngay vì câu quá đáng cũng được lưu', async () => {
    const me = await t.signUp()
    ai.fake.signals = INSULT
    const res = await play(me, (await startGame(me)).gameId)
    expect(res.body).toMatchObject({ status: 'lost', score: 0, newBadges: [] })
    expect((await me.get('/api/me/stats')).body.stats).toMatchObject({ played: 1, won: 0 })
  })

  it('AI lỗi hoặc tin rỗng: không mất lượt, chơi tiếp được', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me)
    ai.fake.isBroken = true
    expect((await play(me, gameId)).status).toBe(502)
    expect((await play(me, gameId, { message: '  ' })).status).toBe(400)
    expect(await getCurrent(me)).toMatchObject({ turnsUsed: 0, score: 30 })
    ai.fake.isBroken = false
    expect((await play(me, gameId)).status).toBe(200)
  })

  it('thống kê chỉ cho người đã đăng nhập', async () => {
    expect((await t.openBrowser().get('/api/me/stats')).status).toBe(401)
  })
})

describe('giới hạn gọi AI', () => {
  beforeEach(() => {
    t.store.close()
    t = createTestApp({ llm: ai.llm, aiLimitsPerMinute: { user: 2, guestIp: 3 } })
  })

  it('người đã đăng nhập: quá giới hạn thì 429, không trừ lượt, chờ xong chơi tiếp', async () => {
    const me = await t.signUp()
    const { gameId } = await startGame(me)
    await play(me, gameId)
    await me.post('/api/hint').send({ gameId }) // Quân sư cũng tính
    const res = await play(me, gameId)
    expect(res.status).toBe(429)
    expect(res.body).toEqual({ error: 'Bạn nhắn nhanh quá, chờ 60 giây nhé', retryAfterSeconds: 60 })
    expect(await getCurrent(me)).toMatchObject({ turnsUsed: 1 })
    expect(ai.calls).toHaveLength(2)
    t.clock.now += 60_000
    expect((await play(me, gameId)).status).toBe(200)
  })
})
