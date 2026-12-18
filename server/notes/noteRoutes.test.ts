import { afterEach, describe, expect, it } from 'vitest'
import type { Note, NoteInput, NoteListResponse, NoteResponse } from '../../shared/contract'
import { NOTE_LIMITS } from '../../shared/contract'
import { createTestApp } from '../account/testHelpers'

// Sổ tay cá nhân (W4, F62): chỉ người đã đăng nhập, chỉ thấy và sửa ghi chú của mình.

const PHRASE: NoteInput = { kind: 'phrase', title: 'Câu mở đầu hay', content: 'Mẹ ơi, con biết con sai rồi.', dossierId: null, tags: ['xin lỗi'] }

let t: ReturnType<typeof createTestApp>
afterEach(() => t?.store.close())

async function setup() {
  t = createTestApp()
  const me = await t.signUp()
  const other = await t.signUp({ email: 'khac@example.com' })
  return { me, other }
}
type Browser = Awaited<ReturnType<typeof setup>>['me']

const create = (b: Browser, body: unknown) => b.post('/api/notes').send(body as object)
const list = async (b: Browser, query = '') => ((await b.get(`/api/notes${query}`)).body as NoteListResponse).notes
const createDossier = async (b: Browser, name: string) => (await b.post('/api/dossiers').send({ name, commStyle: 'mixed', reasonDifficulty: 'medium', chatLang: 'vi' })).body.dossier.id as string

describe('/api/notes: đăng nhập', () => {
  it('khách: mọi route 401', async () => {
    t = createTestApp()
    const guest = t.openBrowser()
    expect((await guest.get('/api/notes')).status).toBe(401)
    expect((await guest.post('/api/notes').send(PHRASE)).status).toBe(401)
    expect((await guest.put('/api/notes/abc').send(PHRASE)).status).toBe(401)
    expect((await guest.delete('/api/notes/abc')).status).toBe(401)
  })
})

describe('/api/notes: tạo và kiểm dữ liệu', () => {
  it('tạo: 201, tiêu đề và thẻ được trim, thẻ trùng (không phân biệt hoa thường) bị bỏ, dossierId mặc định null', async () => {
    const { me } = await setup()
    const res = await create(me, { kind: 'insight', title: '  Gọi tên cảm xúc  ', content: '  Nói "chắc em mệt lắm" trước khi giải thích.\nRồi hỏi một câu mở.  ', tags: [' Voss ', 'voss', 'cảm xúc'] })
    expect(res.status).toBe(201)
    const note = (res.body as NoteResponse).note
    expect(note).toMatchObject({ kind: 'insight', title: 'Gọi tên cảm xúc', content: 'Nói "chắc em mệt lắm" trước khi giải thích.\nRồi hỏi một câu mở.', tags: ['Voss', 'cảm xúc'], dossierId: null })
    expect(note.id).toEqual(expect.any(String))
    expect(note.createdAt).toBe(t.clock.now)
    expect(note.updatedAt).toBe(t.clock.now)
    expect(note).not.toHaveProperty('userId')
  })

  it('400: loại lạ, tiêu đề 0 hoặc > 80, nội dung 0 hoặc > 600, thẻ sai dạng, > 5 thẻ khác nhau, dossierId không phải chuỗi', async () => {
    const { me } = await setup()
    const bad: unknown[] = [
      null,
      { ...PHRASE, kind: 'secret' },
      { ...PHRASE, title: '   ' },
      { ...PHRASE, title: 'a'.repeat(NOTE_LIMITS.title + 1) },
      { ...PHRASE, title: 3 },
      { ...PHRASE, content: '' },
      { ...PHRASE, content: 'a'.repeat(NOTE_LIMITS.content + 1) },
      { ...PHRASE, tags: 'xin lỗi' },
      { ...PHRASE, tags: [''] },
      { ...PHRASE, tags: [7] },
      { ...PHRASE, tags: ['a'.repeat(NOTE_LIMITS.tag + 1)] },
      { ...PHRASE, tags: ['1', '2', '3', '4', '5', '6'] },
      { ...PHRASE, dossierId: 42 },
      { ...PHRASE, dossierId: '' },
    ]
    for (const body of bad) expect((await create(me, body)).status, JSON.stringify(body)?.slice(0, 60)).toBe(400)
    expect(await list(me)).toEqual([])
  })

  it('đúng giới hạn thì nhận: 80 / 600 ký tự tiếng Việt, 5 thẻ 24 ký tự; 7 thẻ nhưng chỉ 5 thẻ khác nhau vẫn được', async () => {
    const { me } = await setup()
    const ok = await create(me, { ...PHRASE, title: 'ệ'.repeat(80), content: 'ữ'.repeat(600), tags: ['1', '2', '3', '4', 'x'.repeat(24)] })
    expect(ok.status).toBe(201)
    const dup = await create(me, { ...PHRASE, tags: ['a', 'A', 'b', 'c', 'd', 'e', 'E'] })
    expect((dup.body as NoteResponse).note.tags).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('thiếu tags thì là danh sách rỗng; ký tự điều khiển và ký tự định hướng bị bỏ', async () => {
    const { me } = await setup()
    const res = await create(me, { kind: 'phrase', title: 'A\u202eB\u0000C', content: 'dòng 1\r\ndòng 2\u0007' })
    expect((res.body as NoteResponse).note).toMatchObject({ title: 'AB C', content: 'dòng 1\ndòng 2', tags: [] })
  })

  it('dossierId: hồ sơ của mình thì nhận; của người khác hay không có thì 404', async () => {
    const { me, other } = await setup()
    const mine = await createDossier(me, 'Mẹ')
    const theirs = await createDossier(other, 'Linh')
    expect((await create(me, { ...PHRASE, dossierId: mine })).status).toBe(201)
    expect((await create(me, { ...PHRASE, dossierId: theirs })).status).toBe(404)
    expect((await create(me, { ...PHRASE, dossierId: 'khong-co' })).status).toBe(404)
    expect(await list(me)).toHaveLength(1)
  })

  it(`tối đa ${NOTE_LIMITS.max} ghi chú mỗi người: thêm nữa thì 409; người khác không bị ảnh hưởng`, async () => {
    const { me, other } = await setup()
    const meId = t.store.findUserByEmail('ban@example.com')!.id
    for (let i = 0; i < NOTE_LIMITS.max; i++) t.store.createNote(meId, { kind: 'phrase', title: `Ghi chú ${i}`, content: 'x', dossierId: null, tags: [] }, t.clock.now)
    expect((await create(me, PHRASE)).status).toBe(409)
    expect((await create(other, PHRASE)).status).toBe(201)
  })
})

describe('/api/notes: đọc, sửa, xoá', () => {
  it('danh sách mới sửa trước, chỉ của mình; ?dossierId= lọc theo người quen', async () => {
    const { me, other } = await setup()
    const mom = await createDossier(me, 'Mẹ')
    const a = (await create(me, { ...PHRASE, title: 'A' })).body.note as Note
    t.clock.now += 1000
    await create(me, { ...PHRASE, title: 'B', dossierId: mom })
    t.clock.now += 1000
    await create(other, { ...PHRASE, title: 'Của người khác' })
    expect((await list(me)).map((n) => n.title)).toEqual(['B', 'A'])
    t.clock.now += 1000
    await me.put(`/api/notes/${a.id}`).send({ ...PHRASE, title: 'A đã sửa' })
    expect((await list(me)).map((n) => n.title)).toEqual(['A đã sửa', 'B'])
    expect((await list(me, `?dossierId=${mom}`)).map((n) => n.title)).toEqual(['B'])
    expect(await list(me, '?dossierId=khong-co')).toEqual([])
    expect((await me.get('/api/notes?dossierId=')).status).toBe(400)
  })

  it('sửa: 200, đổi updatedAt giữ createdAt; ghi chú của người khác hay không có: 404 (kể cả khi body sai); body sai: 400', async () => {
    const { me, other } = await setup()
    const note = (await create(me, PHRASE)).body.note as Note
    t.clock.now += 5000
    const res = await me.put(`/api/notes/${note.id}`).send({ ...PHRASE, kind: 'playbook_pin', title: 'Thẻ Lewicki', tags: [] })
    expect(res.status).toBe(200)
    expect((res.body as NoteResponse).note).toMatchObject({ id: note.id, kind: 'playbook_pin', title: 'Thẻ Lewicki', tags: [], createdAt: note.createdAt, updatedAt: t.clock.now })
    expect((await other.put(`/api/notes/${note.id}`).send({ ...PHRASE, title: 'Chiếm' })).status).toBe(404)
    expect((await other.put(`/api/notes/${note.id}`).send({})).status).toBe(404)
    expect((await me.put('/api/notes/khong-co').send(PHRASE)).status).toBe(404)
    expect((await me.put(`/api/notes/${note.id}`).send({ ...PHRASE, title: '' })).status).toBe(400)
    expect((await list(me))[0].title).toBe('Thẻ Lewicki')
  })

  it('xoá: 204, xoá lại 404; người khác xoá ghi chú của mình: 404 và ghi chú vẫn còn', async () => {
    const { me, other } = await setup()
    const keep = (await create(me, { ...PHRASE, title: 'Giữ' })).body.note as Note
    const drop = (await create(me, { ...PHRASE, title: 'Xoá' })).body.note as Note
    expect((await other.delete(`/api/notes/${keep.id}`)).status).toBe(404)
    expect((await me.delete(`/api/notes/${drop.id}`)).status).toBe(204)
    expect((await me.delete(`/api/notes/${drop.id}`)).status).toBe(404)
    expect((await list(me)).map((n) => n.title)).toEqual(['Giữ'])
  })

  it('xoá hồ sơ người quen thì ghi chú về người đó bị xoá theo (ON DELETE CASCADE), ghi chú khác còn nguyên', async () => {
    const { me } = await setup()
    const mom = await createDossier(me, 'Mẹ')
    await create(me, { ...PHRASE, title: 'Về mẹ', dossierId: mom })
    await create(me, { ...PHRASE, title: 'Chung' })
    expect((await me.delete(`/api/dossiers/${mom}`)).status).toBe(204)
    expect((await list(me)).map((n) => n.title)).toEqual(['Chung'])
  })

  it('xoá tài khoản thì mất hết sổ tay', async () => {
    const { me } = await setup()
    await create(me, PHRASE)
    const meId = t.store.findUserByEmail('ban@example.com')!.id
    t.store.deleteUser(meId)
    expect(t.store.listNotes(meId)).toEqual([])
  })
})
