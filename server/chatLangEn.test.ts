import request from 'supertest'
import { describe, expect, it } from 'vitest'
import type { LlmRequest, Llm } from './llm'
import { createApp } from './app'
import { createMockLlm } from './llm'
import { getPersona } from './personas'
import { buildHintSystemPrompt, toLlmHistory } from './prompt'
import { buildTurnSystemPrompt } from './turnPrompt'
import { findScenario, SCENARIOS, scenariosFor } from '../shared/scenarios'
import { SCENARIOS_EN } from '../shared/scenarios.en'

// v3.0 W0 (F40): 5 kịch bản viết bản địa tiếng Anh, chấm "respect" theo giọng điệu chứ không theo "dạ/ạ".

// Chữ chỉ tiếng Việt mới có (ă â đ ê ô ơ ư, dấu nặng, hỏi, ngã). Bỏ á à é è... vì tiếng Anh cũng dùng (café).
const VIETNAMESE = /[ăâđêôơưạảãằắặẳẵầấậẩẫẹẻẽềếệểễịỉĩọỏõồốộổỗờớợởỡụủũừứựửữỳỵỷỹ]/i
// playerAddress được phép nhắc tên "dạ/ạ/thưa" để nói rõ là KHÔNG cần; bỏ đúng cụm đó trước khi soi.
const withoutParticleNote = (s: string) => s.replace(/'?dạ\/ạ(\/thưa)?'?/g, '')

function spyLlm(reply = '{"signals":{"responsibility":2,"empathy":2,"repair":2,"respect":1,"excuse":false,"minimize":false,"contempt":false,"repeat":false,"trigger":false,"secretWish":false},"reply":"fine. go on"}') {
  const seen: LlmRequest[] = []
  const llm: Llm = {
    async generateJson(req) {
      seen.push(req)
      return reply
    },
  }
  return { llm, seen }
}

describe('kịch bản tiếng Anh: cùng bộ khung với bản tiếng Việt', () => {
  it('cùng id, cùng thứ tự, cùng độ khó', () => {
    expect(SCENARIOS_EN.map((s) => [s.id, s.difficulty])).toEqual(SCENARIOS.map((s) => [s.id, s.difficulty]))
  })

  it.each(SCENARIOS_EN.map((s) => [s.id, s]))('%s viết hoàn toàn bằng tiếng Anh, đủ trường', (_, s) => {
    for (const field of [s.title, s.partnerName, s.persona, s.situation, s.opening]) {
      expect(field.trim()).not.toBe('')
      expect(field).not.toMatch(VIETNAMESE)
    }
  })

  it('không dịch máy: không câu nào trùng nguyên văn bản tiếng Việt', () => {
    for (const en of SCENARIOS_EN) {
      const vi = SCENARIOS.find((s) => s.id === en.id)!
      expect(en.situation).not.toBe(vi.situation)
      expect(en.opening).not.toBe(vi.opening)
    }
  })

  it('findScenario theo ngôn ngữ: bản en gắn chatLang, bản vi giữ nguyên như v2', () => {
    expect(findScenario('me-diem-thap', 'en')).toMatchObject({ partnerName: 'Mum', chatLang: 'en' })
    expect(findScenario('me-diem-thap')).toBe(SCENARIOS[1])
    expect(findScenario('me-diem-thap')!.chatLang).toBeUndefined()
    expect(scenariosFor('en')).toHaveLength(SCENARIOS.length)
  })
})

describe('hồ sơ nhân vật tiếng Anh', () => {
  it.each(SCENARIOS_EN.map((s) => [s.id]))('%s đủ hồ sơ, viết bằng tiếng Anh', (id) => {
    const p = getPersona(id, 'en')
    expect(p).toBeDefined()
    expect(p!.voice.length).toBeGreaterThanOrEqual(4)
    expect(p!.softensWhen.length).toBeGreaterThanOrEqual(4)
    expect(p!.angersWhen.length).toBeGreaterThanOrEqual(4)
    const all = [...p!.voice, ...p!.softensWhen, ...p!.angersWhen, ...Object.values(p!.sampleLines!), p!.secretWish]
    for (const line of all) expect(line).not.toMatch(VIETNAMESE)
    expect(withoutParticleNote(p!.playerAddress)).not.toMatch(VIETNAMESE)
    // Chuẩn lịch sự tiếng Anh: nói rõ không đòi tiểu từ tiếng Việt.
    expect(p!.playerAddress).toMatch(/No Vietnamese particles/)
    expect(p).not.toBe(getPersona(id, 'vi'))
  })

  it('/api/scenarios?lang=en trả bản tiếng Anh và không lộ điều thầm mong', async () => {
    const res = await request(createApp({ llm: createMockLlm() })).get('/api/scenarios?lang=en')
    expect(res.status).toBe(200)
    expect(res.body.map((s: { partnerName: string }) => s.partnerName)).toEqual(SCENARIOS_EN.map((s) => s.partnerName))
    const body = JSON.stringify(res.body)
    for (const s of SCENARIOS_EN) expect(body).not.toContain(getPersona(s.id, 'en')!.secretWish)
  })

  it('/api/scenarios với lang lạ hoặc không có lang vẫn là tiếng Việt như v2', async () => {
    const app = createApp({ llm: createMockLlm() })
    for (const q of ['', '?lang=fr', '?lang[]=en']) {
      const res = await request(app).get(`/api/scenarios${q}`)
      expect(res.body[0].partnerName).toBe(SCENARIOS[0].partnerName)
    }
  })
})

describe('prompt tiếng Anh: chấm respect theo giọng điệu', () => {
  const maya = findScenario('nguoi-yeu-ky-niem', 'en')!

  it('bộ chấm và nhân vật làm việc bằng tiếng Anh, có điều thầm mong', () => {
    const p = buildTurnSystemPrompt(maya, 30, 10)
    expect(p).toContain('Reply in English only')
    expect(p).toContain('Do NOT expect honorifics or Vietnamese particles')
    expect(p).toContain(getPersona(maya.id, 'en')!.secretWish)
    expect(p).not.toContain('Xưng hô') // không lẫn luật chấm của bản tiếng Việt
  })

  it('Wingman không biết điều thầm mong', () => {
    for (const s of scenariosFor('en')) expect(buildHintSystemPrompt(s, 80)).not.toContain(getPersona(s.id, 'en')!.secretWish)
  })

  it('lượt mở đầu do nhân vật nhắn được chèn câu mở bằng đúng ngôn ngữ', () => {
    expect(toLlmHistory([{ role: 'partner', text: 'hi' }], 'en')[0].text).toBe('(The player just opened the chat)')
  })
})

describe('POST /api/turn và /api/hint với chatLang', () => {
  it('chatLang en: dùng prompt tiếng Anh và hồ sơ tiếng Anh, điểm vẫn do code tính', async () => {
    const { llm, seen } = spyLlm()
    const res = await request(createApp({ llm }))
      .post('/api/turn')
      .send({ scenarioId: 'giang-vien-tre-han', chatLang: 'en', score: 20, history: [{ role: 'partner', text: 'Good morning.' }], message: 'Dear Dr. Harris, I am sorry.' })
    expect(res.status).toBe(200)
    expect(seen[0].system).toContain('Dr. Harris')
    expect(seen[0].system).toContain('Reply in English only')
    expect(seen[0].history[0].text).toBe('(The player just opened the chat)')
    expect(res.body.reasonCodes).toEqual(['RESPONSIBILITY_HIGH', 'EMPATHY_HIGH', 'REPAIR_HIGH', 'RESPECT_HIGH'])
  })

  it('không gửi chatLang: giữ nguyên hành vi v2 (prompt tiếng Việt)', async () => {
    const { llm, seen } = spyLlm()
    await request(createApp({ llm })).post('/api/turn').send({ scenarioId: 'giang-vien-tre-han', score: 20, history: [], message: 'Em xin lỗi thầy ạ' })
    expect(seen[0].system).toContain('Thầy Minh')
  })

  it('chatLang sai giá trị: 400, không gọi AI', async () => {
    const { llm, seen } = spyLlm()
    const res = await request(createApp({ llm })).post('/api/turn').send({ scenarioId: 'giang-vien-tre-han', chatLang: 'fr', score: 20, history: [], message: 'hi' })
    expect(res.status).toBe(400)
    expect(res.body.error).toContain('chatLang')
    expect(seen).toHaveLength(0)
  })

  it('Wingman tiếng Anh nhận transcript tiếng Anh', async () => {
    const { llm, seen } = spyLlm('{"suggestion":"I messed up.","why":"Owning it lands."}')
    const res = await request(createApp({ llm }))
      .post('/api/hint')
      .send({ scenarioId: 'me-diem-thap', chatLang: 'en', score: 40, history: [{ role: 'partner', text: 'Explain this 35% please' }] })
    expect(res.status).toBe(200)
    expect(seen[0].system).toContain('Wingman')
    expect(seen[0].message).toContain('Conversation so far:\nMum: Explain this 35% please')
  })
})
