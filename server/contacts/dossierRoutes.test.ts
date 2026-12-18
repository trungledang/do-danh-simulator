import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dossier, DossierInput } from '../../shared/contract'
import { createTestApp, PHO_BO } from '../account/testHelpers'
import { MAX_DOSSIERS } from './dossierRoutes'

// Hồ sơ người quen (v3.0 W2, F48–F49): CRUD cần đăng nhập, điều thầm mong ẩn không lộ.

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
