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
    const on = await request(createApp({ llm: createMockLlm(), store: createSqliteStore(':memory:'), mailer: { send: async () => {} } })).get('/api/me')
    expect(on.body).toEqual({ user: null, accountsEnabled: true })
  })

  it('tắt tài khoản: route đăng nhập không tồn tại, khách vẫn chơi được', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'ban@example.com', password: 'x' })
    expect(login.status).toBe(404)
    const turn = await request(app)
      .post('/api/turn')
      .send({ scenarioId: 'me-diem-thap', score: 30, history: [], message: 'con xin lỗi mẹ' })
    expect(turn.status).toBe(200)
  })

  it('JSON hỏng: 400 gọn, không lộ stack', async () => {
    const res = await request(app).post('/api/turn').set('Content-Type', 'application/json').send('{hỏng')
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Yêu cầu không hợp lệ' })
  })
})
