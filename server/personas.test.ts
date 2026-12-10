import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { SCENARIOS } from '../shared/scenarios'
import { createApp } from './app'
import { createMockLlm } from './llm'
import { getPersona } from './personas'
import { buildHintSystemPrompt, buildTurnSystemPrompt } from './prompt'

describe('personas', () => {
  it.each(SCENARIOS.map((s) => [s.id]))('%s có hồ sơ đầy đủ', (id) => {
    const p = getPersona(id)
    expect(p).toBeDefined()
    expect(p!.voice.length).toBeGreaterThanOrEqual(3)
    expect(p!.softensWhen.length).toBeGreaterThanOrEqual(3)
    expect(p!.angersWhen.length).toBeGreaterThanOrEqual(3)
    expect(p!.secretWish.trim()).not.toBe('')
    for (const line of Object.values(p!.sampleLines)) expect(line.trim()).not.toBe('')
  })

  it('/api/scenarios không làm lộ điều thầm mong', async () => {
    const res = await request(createApp({ llm: createMockLlm() })).get('/api/scenarios')
    const body = JSON.stringify(res.body)
    for (const s of SCENARIOS) expect(body).not.toContain(getPersona(s.id)!.secretWish)
  })

  it('system prompt chứa hồ sơ nhân vật để AI nhập vai', () => {
    const s = SCENARIOS[0]
    expect(buildTurnSystemPrompt(s, 30, 10)).toContain(getPersona(s.id)!.secretWish)
  })
})

describe('Quân sư không biết bí mật (chặn lộ đáp án từ gốc)', () => {
  it.each(SCENARIOS.map((s) => [s.id]))('%s', (id) => {
    const s = SCENARIOS.find((x) => x.id === id)!
    expect(buildHintSystemPrompt(s, 80)).not.toContain(getPersona(id)!.secretWish)
  })
})
