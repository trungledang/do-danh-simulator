import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app'
import { createMockLlm } from './llm'

const app = createApp({ llm: createMockLlm() })

describe('API skeleton', () => {
  it('GET /api/health', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })

  it('GET /api/scenarios trả về >= 3 kịch bản có id duy nhất', async () => {
    const res = await request(app).get('/api/scenarios')
    expect(res.status).toBe(200)
    const ids = res.body.map((s: { id: string }) => s.id)
    expect(ids.length).toBeGreaterThanOrEqual(3)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
