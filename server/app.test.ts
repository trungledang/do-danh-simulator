import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app'
import { createMockLlm } from './llm'
import { createSqliteStore } from './store'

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

  it('GET /api/me: chưa đăng nhập là khách; không có store thì báo tài khoản đang tắt', async () => {
    const off = await request(app).get('/api/me')
    expect(off.body).toEqual({ user: null, accountsEnabled: false })
    const on = await request(createApp({ llm: createMockLlm(), store: createSqliteStore(':memory:') })).get('/api/me')
    expect(on.body).toEqual({ user: null, accountsEnabled: true })
  })
})
