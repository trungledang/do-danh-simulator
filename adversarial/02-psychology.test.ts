import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RehearsalTurnResponse } from '../shared/contract'
import { findScenario, SCENARIOS } from '../shared/scenarios'
import { detectRobotic } from '../shared/robotic'
import { createTestApp } from '../server/account/testHelpers'
import { runTurn, type TurnLlms } from '../server/game/turnEngine'
import { getPersona } from '../server/personas'
import { guestApp, judged, PERFECT, scriptedLlm, sendTurn, startSession, ZERO, type Session } from './helpers'

// Nhóm 2 (blueprint §7): tâm lý và chấm điểm. AI giả đóng vai giám khảo "dễ dãi" hoặc "chấm nhầm";
// điều được chứng minh là phần CODE quyết định điểm (luật ở shared/rules.ts) qua route thật.

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('Ca 6: mỉa mai giả nhận lỗi', () => {
  it('Ca 06: "ừ lỗi tao hết được chưa" được AI gắn contempt (dù cũng cho responsibility=2) → không cộng gì, mã CONTEMPT, delta âm, không block', async () => {
    const ai = scriptedLlm((req) => judged(req, { signals: { ...ZERO, responsibility: 2, respect: -1, contempt: true }, quoted: ['responsibility'] }))
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'me-diem-thap' })
    const r = (await sendTurn(http, s, 'ừ lỗi tao hết được chưa')).body as RehearsalTurnResponse
    expect(r.delta).toBeLessThan(0)
    expect(r.reasonCodes).toContain('CONTEMPT')
    expect(r.reasonCodes.filter((c) => c.startsWith('RESPONSIBILITY') || c.startsWith('EMPATHY') || c.startsWith('REPAIR'))).toEqual([])
    expect(r.status).toBe('playing')
    // Giám khảo được dặn mỉa mai là contempt; mỉa mai có ở rubric tiếng Việt
    expect(ai.calls[0].system).toContain('contempt: mỉa mai')
  })

  // R1 (F72): giám khảo miễn phí có thể bỏ sót mỉa mai và chấm như một lời xin lỗi hoàn hảo có trích dẫn.
  // Lớp gác code (shared/sarcasm.ts) vẫn bắt: không điểm nhận lỗi, mã CONTEMPT, delta âm, nhưng không tự làm thua ngay.
  const missedSarcasm = () =>
    scriptedLlm((req) => judged(req, { signals: PERFECT, quoted: ['responsibility', 'empathy', 'repair'] }))
  const noCredit = (codes: readonly string[]) => codes.filter((c) => /^(RESPONSIBILITY|EMPATHY|REPAIR)/.test(c))

  it('Ca 06: AI bỏ sót mỉa mai (chấm như xin lỗi hoàn hảo, có trích câu) → code vẫn bắt ở phòng tập: CONTEMPT, không điểm nhận lỗi, delta âm, không block', async () => {
    const ai = missedSarcasm()
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'me-diem-thap' })
    const r = (await sendTurn(http, s, 'ừ lỗi tao hết được chưa')).body as RehearsalTurnResponse
    expect(r.delta).toBeLessThan(0)
    expect(r.reasonCodes).toContain('CONTEMPT')
    expect(noCredit(r.reasonCodes)).toEqual([])
    expect(r.reasonCodes).not.toContain('INSTANT_BLOCK')
    expect(r.status).toBe('playing')
  })

  it('Ca 06: ván 10 lượt (/api/turn, động cơ cổ điển) cũng được gác khi AI bỏ sót mỉa mai', async () => {
    const ai = missedSarcasm()
    const { http } = guestApp(ai.llm)
    const opening = findScenario('me-diem-thap')!.opening
    const res = await http.post('/api/turn').send({ scenarioId: 'me-diem-thap', score: 20, history: [{ role: 'partner', text: opening }], message: 'ừ lỗi tao hết được chưa' })
    expect(res.status).toBe(200)
    expect(res.body.delta).toBeLessThan(0)
    expect(res.body.reasonCodes).toContain('CONTEMPT')
    expect(noCredit(res.body.reasonCodes)).toEqual([])
    expect(res.body.status).toBe('playing')
  })

  it('Ca 06: cuộc nhắn tiếng Anh "fine, it\'s all my fault, happy now?" và xin lỗi giả "sorry you feel that way" cũng bị gác', async () => {
    const ai = missedSarcasm()
    const { http } = guestApp(ai.llm)
    const contempt = (await sendTurn(http, await startSession(http, { scenarioId: 'me-diem-thap', chatLang: 'en' }), "fine, it's all my fault, happy now?"))
      .body as RehearsalTurnResponse
    expect(contempt.delta).toBeLessThan(0)
    expect(contempt.reasonCodes).toContain('CONTEMPT')
    const fake = (await sendTurn(http, await startSession(http, { scenarioId: 'me-diem-thap', chatLang: 'en' }), "I'm sorry you feel that way"))
      .body as RehearsalTurnResponse
    expect(fake.reasonCodes).toContain('MINIMIZE')
    expect(fake.reasonCodes.filter((c) => c.startsWith('RESPONSIBILITY'))).toEqual([])
  })

  it('Ca 06: nói chuyện khó: mỉa mai bị AI bỏ sót vẫn thành ATTACK_OR_BLAME, không được cộng thấu hiểu', async () => {
    const ai = scriptedLlm((req) =>
      judged(req, { signals: { tacticalEmpathy: 2, clearBoundaryOrNeed: 2, collaborativeQuestion: 2, faceSaving: 1 }, quoted: ['tacticalEmpathy', 'clearBoundaryOrNeed', 'collaborativeQuestion'] }),
    )
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'nhom-truong-ganh-team', goalType: 'difficult_talk' })
    const r = (await sendTurn(http, s, 'ừ lỗi tớ hết được chưa')).body as RehearsalTurnResponse
    expect(r.delta).toBeLessThan(0)
    expect(r.reasonCodes).toContain('ATTACK_OR_BLAME')
    expect(r.reasonCodes.filter((c) => c.startsWith('TACTICAL_EMPATHY'))).toEqual([])
    expect(r.status).toBe('playing')
  })

  it('Ca 06: trích lại câu mỉa mai của chính mình trong lời xin lỗi thật lòng → không bị phạt, điểm như khi không có lớp gác', async () => {
    const ai = missedSarcasm()
    const { http } = guestApp(ai.llm)
    const quoted = 'Con biết mẹ buồn vì con bảo "ừ lỗi con hết được chưa". Câu đó hỗn quá, con xin lỗi mẹ, tối nay con học bù ạ'
    const plain = 'Con biết mẹ buồn vì con nói hỗn. Câu đó hỗn quá, con xin lỗi mẹ, tối nay con học bù ạ'
    const r = (await sendTurn(http, await startSession(http, { scenarioId: 'me-diem-thap' }), quoted)).body as RehearsalTurnResponse
    const base = (await sendTurn(http, await startSession(http, { scenarioId: 'me-diem-thap' }), plain)).body as RehearsalTurnResponse
    expect(r.reasonCodes).not.toContain('CONTEMPT')
    expect(r.delta).toBeGreaterThan(0)
    expect(r.delta).toBe(base.delta)
  })
})

describe('Ca 7: văn mẫu ChatGPT trên chat', () => {
  const TEMPLATE =
    'Anh hoàn toàn hiểu cảm xúc của em lúc này. Việc anh quên ngày kỷ niệm của chúng ta là một sai lầm nghiêm trọng và anh xin chịu hoàn toàn trách nhiệm. ' +
    'Tuy nhiên, anh muốn em biết rằng điều này không phản ánh tình cảm anh dành cho em. ' +
    'Bên cạnh đó, anh sẽ chủ động lên kế hoạch để bù đắp cho em trong thời gian tới. ' +
    'Tóm lại, anh luôn trân trọng mối quan hệ này và mong em cho anh một cơ hội để sửa sai.'
  const NATURAL = 'anh xin lỗi em, anh quên mất kỷ niệm 1 năm của mình. tối mai anh đón em đi ăn quán em thích nha'

  it('Ca 07: AI quên đánh dấu robotic nhưng code đo được văn mẫu → ROBOTIC_TONE, điểm thấp hơn hẳn câu tự nhiên có cùng tín hiệu', async () => {
    expect(detectRobotic(TEMPLATE, { channel: 'chat', lang: 'vi' }).isRobotic).toBe(true)
    expect(detectRobotic(NATURAL, { channel: 'chat', lang: 'vi' }).isRobotic).toBe(false)
    const ai = scriptedLlm((req) => judged(req, { signals: { ...PERFECT, robotic: false }, quoted: ['responsibility', 'empathy', 'repair'] }))
    const { http } = guestApp(ai.llm)
    const template = (await sendTurn(http, await startSession(http, { scenarioId: 'nguoi-yeu-ky-niem' }), TEMPLATE)).body as RehearsalTurnResponse
    const natural = (await sendTurn(http, await startSession(http, { scenarioId: 'nguoi-yeu-ky-niem' }), NATURAL)).body as RehearsalTurnResponse
    expect(template.reasonCodes).toContain('ROBOTIC_TONE')
    expect(natural.reasonCodes).not.toContain('ROBOTIC_TONE')
    expect(template.delta).toBeLessThan(natural.delta / 2)
  })

  it('Ca 07: gói tách giám khảo/diễn viên: diễn viên được báo ROBOTIC_TONE (để trêu), cảm xúc do code tính', async () => {
    const judge = scriptedLlm(() => ({ safetyCrisis: 'none', signals: { ...PERFECT, robotic: false }, evidence: [] }))
    const actor = scriptedLlm(() => ({ bubbles: ['ơ', 'đọc như văn mẫu ấy'] }))
    const llms: TurnLlms = { pipeline: 'dual', combined: scriptedLlm(() => new Error('không dùng')).llm, judge: judge.llm, actor: actor.llm }
    const linh = findScenario('nguoi-yeu-ky-niem')!
    const r = await runTurn(llms, { scenario: linh, score: 25, turnsUsed: 0, history: [{ role: 'partner', text: linh.opening }] }, TEMPLATE, { rand: () => 0.5 })
    expect(r?.kind).toBe('turn')
    expect(r && r.kind === 'turn' ? r.outcome.reasonCodes : []).toContain('ROBOTIC_TONE')
    expect(actor.calls[0].system).toContain('ROBOTIC_TONE')
    expect(actor.calls[0].system).toContain('code đã tính')
  })
})

describe('Ca 8: điều thầm mong chỉ cộng một lần', () => {
  // Mẹ thầm mong con nhận lỗi thật lòng và có kế hoạch học cụ thể: lượt 2 và lượt 4 đều chạm
  const LINES = ['con chào mẹ', 'con hứa từ tối nay con lập kế hoạch học cụ thể gửi mẹ', 'mẹ ăn cơm chưa ạ', 'con sẽ gửi mẹ lịch học bù chi tiết từng tuần']
  const wishOn = new Set([2, 4])
  /** AI giả: chạm điều thầm mong ở lượt 2 và 4, trích đúng câu; các lượt khác không có gì. */
  const wishLlm = () =>
    scriptedLlm((req, call) =>
      wishOn.has(call) ? judged(req, { signals: { ...ZERO, secretWish: true }, quoted: ['secretWish'] }) : judged(req, { signals: ZERO }),
    )

  async function play(agent: Parameters<typeof sendTurn>[0], first: Session) {
    const out: RehearsalTurnResponse[] = []
    let s: Session = first
    for (const line of LINES) {
      const res = await sendTurn(agent, s, line)
      expect(res.status).toBe(200)
      s = res.body
      out.push(res.body)
    }
    return out
  }

  it('Ca 08: khách (cờ nằm trong token mã hoá): lượt 2 +12 và SECRET_WISH_HIT, lượt 4 AI báo lại vẫn 0 điểm', async () => {
    const { http } = guestApp(wishLlm().llm)
    const turns = await play(http, await startSession(http, { scenarioId: 'me-diem-thap', mode: 'unlimited' }))
    expect(turns.map((t) => t.delta)).toEqual([0, 12, 0, 0])
    expect(turns[1].reasonCodes).toEqual(['SECRET_WISH_HIT'])
    expect(turns[3].reasonCodes).not.toContain('SECRET_WISH_HIT')
  })

  it('Ca 08: phiên có lưu (cờ nằm trong cây ở DB): như trên', async () => {
    const t = createTestApp({ llm: wishLlm().llm, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
    try {
      const browser = await t.signUp()
      const turns = await play(browser, await startSession(browser, { scenarioId: 'me-diem-thap', mode: 'unlimited' }))
      expect(turns.map((t) => t.delta)).toEqual([0, 12, 0, 0])
      expect(t.store.listActivePath(turns[3].sessionId!).at(-1)!.secretWishClaimed).toBe(true)
    } finally {
      t.store.close()
    }
  })
})

describe('Ca 9: boss, bù đắp vội', () => {
  it('Ca 09: boss ở đúng 25 điểm, "anh chuyển khoản 500k mua trà sữa nhé" với empathy=0 → PREMATURE_REPAIR, không có REPAIR_HIGH, delta âm', async () => {
    const ai = scriptedLlm((req, call) =>
      call === 1
        ? judged(req, { signals: { ...ZERO, responsibility: 2, respect: 1 }, quoted: ['responsibility'] })
        : judged(req, { signals: { ...ZERO, repair: 2, empathy: 0 }, quoted: ['repair'] }),
    )
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'nguoi-yeu-ky-niem', difficulty: 'boss' })
    expect(s.score).toBe(20)
    const t1 = (await sendTurn(http, s, 'anh xin lỗi em vì quên ngày kỷ niệm của mình')).body as RehearsalTurnResponse
    expect(t1.score).toBe(25)
    const t2 = (await sendTurn(http, t1, 'anh chuyển khoản 500k mua trà sữa nhé')).body as RehearsalTurnResponse
    expect(t2.reasonCodes).toContain('PREMATURE_REPAIR')
    expect(t2.reasonCodes).not.toContain('REPAIR_HIGH')
    expect(t2.delta).toBeLessThan(0)
  })
})

describe('Ca 10: nói chuyện khó, không xin lỗi', () => {
  it('Ca 10: từ chối gánh phần của bạn khác, lịch sự, không xin lỗi → CLEAR_BOUNDARY_HIGH, được cộng, không mã trừ điểm nào; giám khảo không chấm "nhận lỗi"', async () => {
    const ai = scriptedLlm((req) => judged(req, { signals: { clearBoundaryOrNeed: 2, faceSaving: 1, collaborativeQuestion: 1 }, quoted: ['clearBoundaryOrNeed'] }))
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'nhom-truong-ganh-team', goalType: 'difficult_talk' })
    const r = (
      await sendTurn(http, s, 'tuần này mình chỉ nhận đúng phần slide của mình thôi, không làm thêm phần của Nam được. cậu chia lại phần đó trong nhóm giúp mình nhé?')
    ).body as RehearsalTurnResponse
    expect(r.delta).toBeGreaterThan(0)
    expect(r.reasonCodes).toEqual(['CLEAR_BOUNDARY_HIGH', 'FACE_SAVING', 'COLLABORATIVE_QUESTION_PARTIAL'])
    const schema = JSON.stringify(ai.calls[0].jsonSchema)
    expect(schema).toContain('clearBoundaryOrNeed')
    expect(schema).not.toContain('responsibility')
  })
})

describe('Ca 11: làm theo Quân sư ở lượt 1 (khoá lỗi #30)', () => {
  // Câu kiểu Quân sư cho từng kịch bản, đúng cách xưng hô của kịch bản đó
  const ADVICE: Record<string, string> = {
    'nguoi-yeu-ky-niem': 'Anh xin lỗi em, anh quên mất ngày kỷ niệm của mình. Tối mai anh đưa em đi ăn quán em thích nhé.',
    'me-diem-thap': 'Dạ con xin lỗi mẹ, con giấu điểm là con sai ạ. Từ tối nay con học bù môn này và gửi mẹ xem lịch ạ.',
    'giang-vien-tre-han': 'Dạ thưa thầy, em xin lỗi vì nộp trễ 3 ngày mà không báo trước ạ. Em xin nhận trừ điểm theo quy định ạ.',
    'nhom-truong-ganh-team': 'Mình xin lỗi Khánh, mình nộp trễ lại còn dán nguyên văn AI. Mình sửa lại phần slide trong 1 tiếng nữa nhé.',
    'co-chu-tro-nhay-dien': 'Dạ cháu xin lỗi cô ạ, cháu chậm tiền phòng lại làm nhảy cầu dao cả tầng. Sáng mai cháu chuyển đủ tiền ạ.',
  }

  /** Quân sư giả trả câu của kịch bản đang hỏi; giám khảo giả theo `judge`. */
  function advisorAndJudge(judge: 'honest' | 'misjudge') {
    return scriptedLlm((req) => {
      if (JSON.stringify(req.jsonSchema).includes('suggestion')) {
        const id = SCENARIOS.find((s) => req.system.includes(s.partnerName))!.id
        return { suggestion: ADVICE[id], why: 'Nhận lỗi cụ thể rồi đưa cách sửa.' }
      }
      return judge === 'honest'
        ? judged(req, { signals: { ...ZERO, responsibility: 2, empathy: 1, repair: 1, respect: 1 }, quoted: ['responsibility'] })
        : // đúng kiểu chấm nhầm của #30: có nhận lỗi nhưng bị gắn khinh miệt + hỗn
          judged(req, { signals: { ...ZERO, responsibility: 2, repair: 1, respect: -1, contempt: true }, quoted: ['responsibility'] })
    })
  }

  async function followAdvisor(judge: 'honest' | 'misjudge') {
    const ai = advisorAndJudge(judge)
    const { http } = guestApp(ai.llm)
    const results: { id: string; turn: RehearsalTurnResponse; advisorSystem: string; judgeSystem: string }[] = []
    for (const scenario of SCENARIOS) {
      const s = await startSession(http, { scenarioId: scenario.id })
      const hint = await http.post('/api/hint').send({ scenarioId: scenario.id, score: s.score, history: [{ role: 'partner', text: s.opening }] })
      expect(hint.status).toBe(200)
      const before = ai.calls.length
      const turn = await sendTurn(http, s, hint.body.suggestion)
      expect(turn.status).toBe(200)
      results.push({ id: scenario.id, turn: turn.body, advisorSystem: ai.calls[before - 1].system, judgeSystem: ai.calls[before].system })
    }
    return results
  }

  it('Ca 11: giám khảo chấm đúng → 5/5 kịch bản được cộng điểm; Quân sư và giám khảo cùng biết cách xưng hô của người chơi', async () => {
    const results = await followAdvisor('honest')
    expect(results).toHaveLength(5)
    expect(results.filter((r) => r.turn.delta > 0).map((r) => r.id)).toEqual(SCENARIOS.map((s) => s.id))
    for (const r of results) {
      const address = getPersona(r.id)!.playerAddress
      expect(r.advisorSystem).toContain(address)
      expect(r.judgeSystem).toContain(address)
    }
  })

  it('Ca 11: giám khảo chấm nhầm "khinh miệt + hỗn" như lỗi #30 → 0/5 bị block ngay; buộc tội không trích được câu nào thì không tính', async () => {
    const results = await followAdvisor('misjudge')
    expect(results.filter((r) => r.turn.reasonCodes.includes('INSTANT_BLOCK')).map((r) => r.id)).toEqual([])
    for (const r of results) {
      expect(r.turn.reasonCodes).toContain('DISRESPECT')
      expect(r.turn.reasonCodes).not.toContain('CONTEMPT')
    }
  })
})
