import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dossier, DossierDraftResponse, DossierInput } from '../../shared/contract'
import { createTestApp, PHO_BO } from '../account/testHelpers'
import { createApp } from '../app'
import { createEntitlementService, DEFAULT_POLICY } from '../billing/entitlements'
import { createMockLlm, type Llm, type LlmRequest } from '../llm'
import { MAX_DOSSIERS } from './dossierRoutes'

// Hồ sơ người quen (v3.0 W2, F48–F49): CRUD cần đăng nhập, điều thầm mong ẩn không lộ, tạo nhanh từ một câu.

const ME: DossierInput = {
  name: 'Mẹ',
  avatar: '👩',
  age: 48,
  gender: 'nữ',
  roleOrJob: 'giáo viên',
  likes: ['được hỏi han', 'con nói thật'],
  dislikes: ['bị giấu chuyện'],
  commStyle: 'analyst',
  defaultReason: 'mình giấu bài kiểm tra điểm thấp',
  description: 'Nghiêm nhưng thương con.',
  reasonDifficulty: 'hard',
  secretWish: 'muốn con kể trước khi cô giáo gọi',
  hideSecretWish: true,
  chatLang: 'vi',
}

let t: ReturnType<typeof createTestApp>
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  t = createTestApp({ aiLimitsPerMinute: { user: 1000, guestIp: 1000 } })
})
afterEach(() => {
  t.store.close()
  vi.restoreAllMocks()
})

describe('/api/dossiers (đã đăng nhập)', () => {
  it('tạo, liệt kê, sửa, xoá; điều thầm mong đang ẩn không bao giờ trả về', async () => {
    const browser = await t.signUp()
    const created = await browser.post('/api/dossiers').send(ME)
    expect(created.status).toBe(201)
    const d = created.body.dossier as Dossier
    expect(d).toMatchObject({ name: 'Mẹ', age: 48, likes: ['được hỏi han', 'con nói thật'], secretWish: null, hasSecretWish: true })
    expect(JSON.stringify(created.body)).not.toContain('cô giáo gọi')

    const list = await browser.get('/api/dossiers')
    expect(list.body.dossiers).toHaveLength(1)
    expect(JSON.stringify(list.body)).not.toContain('cô giáo gọi')

    // FE không biết điều thầm mong đang ẩn nên gửi null: giữ nguyên
    const kept = await browser.put(`/api/dossiers/${d.id}`).send({ ...ME, roleOrJob: 'hiệu phó', secretWish: null })
    expect(kept.body.dossier).toMatchObject({ roleOrJob: 'hiệu phó', hasSecretWish: true })
    expect(t.store.findDossier(d.id, await meId())!.secretWish).toBe('muốn con kể trước khi cô giáo gọi')

    // Chuỗi rỗng = xoá
    const cleared = await browser.put(`/api/dossiers/${d.id}`).send({ ...ME, secretWish: '' })
    expect(cleared.body.dossier).toMatchObject({ hasSecretWish: false, secretWish: null })

    // Bỏ ẩn thì người chơi thấy lại điều mình viết
    const shown = await browser.put(`/api/dossiers/${d.id}`).send({ ...ME, hideSecretWish: false })
    expect(shown.body.dossier.secretWish).toBe('muốn con kể trước khi cô giáo gọi')

    expect((await browser.delete(`/api/dossiers/${d.id}`)).status).toBe(204)
    expect((await browser.get('/api/dossiers')).body.dossiers).toEqual([])
    expect((await browser.delete(`/api/dossiers/${d.id}`)).status).toBe(404)
  })

  it('chưa đăng nhập thì 401; người khác không sửa hay xoá được hồ sơ của mình', async () => {
    expect((await t.openBrowser().get('/api/dossiers')).status).toBe(401)
    expect((await t.openBrowser().post('/api/dossiers').send(ME)).status).toBe(401)
    const owner = await t.signUp()
    const id = (await owner.post('/api/dossiers').send(ME)).body.dossier.id
    const other = await t.signUp({ email: 'khac@example.com' })
    expect((await other.put(`/api/dossiers/${id}`).send(ME)).status).toBe(404)
    expect((await other.delete(`/api/dossiers/${id}`)).status).toBe(404)
    expect((await other.get('/api/dossiers')).body.dossiers).toEqual([])
  })

  it('kiểm độ dài và giá trị: thiếu tên, tuổi 200, quá 8 ý thích, kiểu giao tiếp lạ đều 400', async () => {
    const browser = await t.signUp()
    for (const bad of [
      { ...ME, name: '   ' },
      { ...ME, age: 200 },
      { ...ME, likes: Array.from({ length: 9 }, (_, i) => `ý ${i}`) },
      { ...ME, commStyle: 'passive' },
      { ...ME, description: 'a'.repeat(601) },
    ]) {
      expect((await browser.post('/api/dossiers').send(bad)).status).toBe(400)
    }
  })

  it('bỏ ký tự điều khiển và ký tự định hướng, gộp ý trùng', async () => {
    const browser = await t.signUp()
    const res = await browser.post('/api/dossiers').send({ ...ME, name: 'Lan\u202e\u0007', likes: ['Trà sữa', 'trà sữa', ' hoa '] })
    expect(res.body.dossier).toMatchObject({ name: 'Lan', likes: ['Trà sữa', 'hoa'] })
  })

  it(`tối đa ${MAX_DOSSIERS} người quen thì 409`, async () => {
    const browser = await t.signUp()
    const userId = await meId()
    for (let i = 0; i < MAX_DOSSIERS; i++) t.store.createDossier(userId, { ...ME, secretWish: null, name: `Bạn ${i}` }, i)
    expect((await browser.post('/api/dossiers').send(ME)).status).toBe(409)
  })
})

/** id người vừa đăng ký bằng email mặc định của createTestApp */
const meId = async (): Promise<string> => t.store.findUserByEmail(PHO_BO.email)!.id

describe('POST /api/dossiers/draft (tạo nhanh từ một câu)', () => {
  function guestApp(llm: Llm, guestTurns = 60) {
    const policy = { ...DEFAULT_POLICY, guest: { ...DEFAULT_POLICY.guest, dailyTurns: guestTurns } }
    const entitlements = createEntitlementService({ store: null, now: () => 1_800_000_000_000, policy })
    return request(createApp({ llm, entitlements, vision: null, aiLimitsPerMinute: { user: 1000, guestIp: 1000 } }))
  }

  it('khách dùng được; AI trả hồ sơ đúng dạng thì dùng bản của AI, điều thầm mong mặc định ẩn', async () => {
    const calls: LlmRequest[] = []
    const llm: Llm = {
      async generateJson(req) {
        calls.push(req)
        return JSON.stringify({
          name: 'Mẹ',
          avatar: '👩',
          age: 50,
          gender: null,
          roleOrJob: 'mẹ',
          likes: ['con về đúng giờ'],
          dislikes: ['bị bỏ mặc chờ cơm'],
          commStyle: 'accommodator',
          defaultReason: 'bạn về muộn mà không báo',
          description: 'Lo cho con, hay thức chờ.',
          secretWish: 'muốn con nhắn một câu trước khi về muộn',
          reasonDifficulty: 'medium',
          chatLang: 'vi',
          opening: 'Giờ này mới về à?',
        })
      },
    }
    const res = await guestApp(llm).post('/api/dossiers/draft').send({ text: 'mẹ mình, 50 tuổi, giận vì mình về muộn' })
    expect(res.status).toBe(200)
    const body = res.body as DossierDraftResponse
    expect(body.draft).toMatchObject({ name: 'Mẹ', age: 50, commStyle: 'accommodator', hideSecretWish: true })
    expect(body.opening).toBe('Giờ này mới về à?')
    // Câu người chơi vào prompt như dữ liệu trong khung, không như lệnh
    expect(calls[0].message).toContain('<<<MÔ TẢ')
    expect(calls[0].system).toContain('DỮ LIỆU')
  })

  it('AI trả sai dạng (chế độ thử) thì tách câu bằng luật và không trừ lượt', async () => {
    const app = guestApp(createMockLlm(), 1)
    for (let i = 0; i < 3; i++) {
      const res = await app.post('/api/dossiers/draft').send({ text: 'mẹ mình, 50 tuổi, giận vì mình về muộn' })
      expect(res.status).toBe(200)
      expect(res.body.draft).toMatchObject({ name: 'mẹ mình', age: 50, defaultReason: 'mình về muộn' })
      expect(res.body.opening).toBe('Có gì thì nói đi.')
    }
  })

  it('AI lỗi hẳn cũng không chặn người chơi; câu quá ngắn hoặc quá dài thì 400', async () => {
    const broken: Llm = { generateJson: async () => Promise.reject(new Error('503')) }
    const app = guestApp(broken)
    const ok = await app.post('/api/dossiers/draft').send({ text: 'Maya, my flatmate, upset because I ate her food', chatLang: 'en' })
    expect(ok.body.draft).toMatchObject({ name: 'Maya', defaultReason: 'I ate her food', chatLang: 'en' })
    expect(ok.body.opening).toBe('What is it?')
    expect((await app.post('/api/dossiers/draft').send({ text: 'mẹ' })).status).toBe(400)
    expect((await app.post('/api/dossiers/draft').send({ text: 'a'.repeat(301) })).status).toBe(400)
  })

  it('hết lượt AI trong ngày thì 429', async () => {
    const llm: Llm = { generateJson: async () => JSON.stringify({ name: 'Lan', age: null, avatar: null, gender: null, roleOrJob: null, likes: [], dislikes: [], commStyle: 'mixed', defaultReason: null, description: null, secretWish: null, reasonDifficulty: 'easy', chatLang: 'vi', opening: null }) }
    const app = guestApp(llm, 1)
    expect((await app.post('/api/dossiers/draft').send({ text: 'Lan, bạn thân' })).status).toBe(200)
    expect((await app.post('/api/dossiers/draft').send({ text: 'Lan, bạn thân' })).status).toBe(429)
  })
})
