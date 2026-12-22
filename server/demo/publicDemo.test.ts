import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../app'
import { createMockLlm, type Llm } from '../llm'
import { createSiteGuard, PROVIDER_QUOTA_TEXT, SITE_BUDGET_TEXT } from './siteGuard'
import { resolveWebDir } from './webStatic'

// F79: bản dùng thử công khai. Mọi người dùng chung một khoá AI miễn phí, nên giới hạn phải tính cho cả trang.
const turnBody = { scenarioId: 'me-diem-thap', score: 30, history: [], message: 'con xin lỗi mẹ' }

describe('bản dùng thử: ngân sách AI chung', () => {
  it('đổi IP không lách được ngân sách của cả trang', async () => {
    const app = createApp({ llm: createMockLlm(), trustProxy: 1, siteGuard: createSiteGuard({ dailyBudget: 2 }) })
    const turn = (ip: string) => request(app).post('/api/turn').set('X-Forwarded-For', ip).send(turnBody)
    expect((await turn('203.0.113.1')).status).toBe(200)
    expect((await turn('203.0.113.2')).status).toBe(200)
    const blocked = await turn('203.0.113.3')
    expect(blocked.status).toBe(429)
    expect(blocked.body.error).toBe(SITE_BUDGET_TEXT)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('route phiên tập (qua cổng admit) cũng trừ cùng ngân sách', async () => {
    const app = createApp({ llm: createMockLlm(), siteGuard: createSiteGuard({ dailyBudget: 1 }) })
    expect((await request(app).post('/api/turn').send(turnBody)).status).toBe(200)
    const pre = await request(app).post('/api/presend').send({ text: 'Em xin lỗi vì về muộn', context: 'Người yêu' })
    expect(pre.status).toBe(429)
    expect(pre.body.error).toBe(SITE_BUDGET_TEXT)
  })

  it('nhà cung cấp báo hết quota: người sau nhận câu dễ hiểu thay vì "đang bận"', async () => {
    const quota: Llm = { generateJson: async () => Promise.reject(Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 })) }
    const app = createApp({ llm: quota, siteGuard: createSiteGuard({ dailyBudget: null }) })
    expect((await request(app).post('/api/turn').send(turnBody)).status).toBe(502)
    const next = await request(app).post('/api/turn').send(turnBody)
    expect(next.status).toBe(429)
    expect(next.body.error).toBe(PROVIDER_QUOTA_TEXT)
  })

  it('/api/me báo publicDemo khi bật, không có khoá này khi tắt', async () => {
    expect((await request(createApp({ llm: createMockLlm(), isPublicDemo: true })).get('/api/me')).body.publicDemo).toBe(true)
    expect((await request(createApp({ llm: createMockLlm() })).get('/api/me')).body).not.toHaveProperty('publicDemo')
  })
})

describe('bản dùng thử: kiểm TRUST_PROXY', () => {
  it('/api/debug/ip chỉ có khi bật, trả IP mà giới hạn lượt đang dùng', async () => {
    expect((await request(createApp({ llm: createMockLlm() })).get('/api/debug/ip')).status).toBe(404)
    const app = createApp({ llm: createMockLlm(), isIpDebug: true, trustProxy: 2 })
    const res = await request(app).get('/api/debug/ip').set('X-Forwarded-For', '198.51.100.7, 203.0.113.9, 10.0.0.1')
    expect(res.body.ip).toBe('203.0.113.9')
  })
})

describe('bản dùng thử: một server phát cả giao diện', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dodanh-web-'))
  mkdirSync(path.join(dir, 'assets'))
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><div id="root"></div>')
  writeFileSync(path.join(dir, 'assets', 'app-abc123.js'), 'console.log(1)')
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const app = createApp({ llm: createMockLlm(), webDir: dir })

  it('địa chỉ của màn trả index.html, API vẫn là JSON', async () => {
    for (const p of ['/', '/practice/import', '/play/me-diem-thap']) {
      const res = await request(app).get(p)
      expect(res.status, p).toBe(200)
      expect(res.text).toContain('id="root"')
      expect(res.headers['cache-control']).toBe('no-cache')
      expect(res.headers['x-content-type-options']).toBe('nosniff')
    }
    expect((await request(app).get('/api/health')).body).toEqual({ ok: true })
  })

  it('file có mã băm được cache lâu; file thiếu trong assets là 404, không phải index.html', async () => {
    const asset = await request(app).get('/assets/app-abc123.js')
    expect(asset.status).toBe(200)
    expect(asset.headers['cache-control']).toContain('immutable')
    expect((await request(app).get('/assets/khong-co.js')).status).toBe(404)
  })

  it('đường /api lạ không bị nuốt thành trang web', async () => {
    const res = await request(app).get('/api/khong-co')
    expect(res.status).toBe(404)
    expect(res.text).not.toContain('id="root"')
  })

  it('resolveWebDir: production mặc định dist, thiếu index.html thì chỉ chạy API', () => {
    expect(resolveWebDir({ WEB_DIR: dir })).toBe(path.resolve(dir))
    expect(resolveWebDir({ WEB_DIR: path.join(dir, 'khong-co') })).toBeNull()
    expect(resolveWebDir({})).toBeNull()
  })
})
