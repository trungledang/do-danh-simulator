import { describe, expect, it, vi } from 'vitest'
import type { GameSettings } from '../../shared/contract'
import { createIdbStore, createMemoryStore, createVault, isExpired, VAULT_DB_NAME, type VaultEntry } from './privacyVault'

const HOUR_MS = 3_600_000

const entry = (id: string, over: Partial<VaultEntry> = {}): Omit<VaultEntry, 'savedAt'> => ({
  id,
  partnerName: 'Lan',
  avatar: '🌸',
  channel: 'chat',
  chatLang: 'vi',
  mode: 'ranked',
  status: 'playing',
  score: 49,
  opening: 'Có gì thì nói đi.',
  turns: [{ user: 'Mình xin lỗi', replies: ['Thôi được.'], delta: 19, reasonCodes: ['RESPONSIBILITY_HIGH'] }],
  ...over,
})

/** Kho có đồng hồ tiêm vào: `clock.at` là giờ hiện tại (ms), `ttl.hours` là cài đặt localTtlHours. */
function setup(hours: GameSettings['localTtlHours']) {
  const clock = { at: 1_000 * HOUR_MS }
  const ttl = { hours }
  const store = createMemoryStore()
  const vault = createVault({ store, now: () => clock.at, getTtlHours: () => ttl.hours })
  return { vault, store, clock, ttl }
}

describe('isExpired', () => {
  it('đúng hạn là hết hạn, trước hạn một chút thì còn', () => {
    expect(isExpired({ savedAt: 0 }, 1, HOUR_MS)).toBe(true)
    expect(isExpired({ savedAt: 0 }, 1, HOUR_MS - 1)).toBe(false)
  })
})

describe('kho riêng tư: tự xoá theo hạn giữ (đồng hồ tiêm vào)', () => {
  it.each([
    [1, 'một giờ'],
    [24, '24 giờ'],
    [168, '7 ngày'],
  ] as const)('hạn %i giờ (%s): còn trong hạn thì giữ, quá hạn thì xoá', async (hours, _label) => {
    const { vault, clock } = setup(hours)
    await vault.save(entry('cu'))
    clock.at += hours * HOUR_MS - 1
    await vault.save(entry('moi'))
    expect((await vault.list()).map((e) => e.id)).toEqual(['moi', 'cu'])
    clock.at += 1 // phiên "cu" vừa đủ hạn
    expect((await vault.list()).map((e) => e.id)).toEqual(['moi'])
    clock.at += hours * HOUR_MS
    expect(await vault.list()).toEqual([])
  })

  it('mỗi lần ghi cũng dọn phiên quá hạn (không chỉ lúc mở danh sách)', async () => {
    const { vault, store, clock } = setup(1)
    await vault.save(entry('a'))
    clock.at += 2 * HOUR_MS
    await vault.save(entry('b'))
    expect((await store.getAll()).map((e) => e.id)).toEqual(['b'])
  })

  it('rút ngắn hạn giữ (7 ngày → 1 giờ) thì lần dọn sau xoá luôn phiên cũ', async () => {
    const { vault, clock, ttl } = setup(168)
    await vault.save(entry('a'))
    clock.at += 3 * HOUR_MS
    expect(await vault.purge()).toBe(0)
    ttl.hours = 1
    expect(await vault.purge()).toBe(1)
    expect(await vault.list()).toEqual([])
  })

  it('ghi lại cùng id là cập nhật phiên đó (thêm lượt), giờ lưu tính lại', async () => {
    const { vault, clock } = setup(24)
    await vault.save(entry('a'))
    clock.at += 5_000
    await vault.save(entry('a', { score: 70 }))
    const [only, ...rest] = await vault.list()
    expect(rest).toEqual([])
    expect(only).toMatchObject({ id: 'a', score: 70, savedAt: clock.at })
  })

  it('Panic Clear: kho trong bộ nhớ rỗng hẳn', async () => {
    const { vault } = setup(24)
    await vault.save(entry('a'))
    await vault.save(entry('b'))
    await vault.clear()
    expect(await vault.list()).toEqual([])
  })
})

describe('kho IndexedDB', () => {
  it('Panic Clear gọi indexedDB.deleteDatabase đúng tên kho', async () => {
    const deleteDatabase = vi.fn(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => request.onsuccess?.(new Event('success')))
      return request
    })
    const open = vi.fn()
    const store = createIdbStore({ deleteDatabase, open } as unknown as IDBFactory)
    await store.destroy()
    expect(deleteDatabase).toHaveBeenCalledWith(VAULT_DB_NAME)
    expect(VAULT_DB_NAME).toBe('do-danh-vault')
    expect(open).not.toHaveBeenCalled() // chưa từng mở thì không mở chỉ để xoá
  })

  it('tab khác còn giữ kết nối (onblocked) thì vẫn xong, trình duyệt xoá khi tab đó nhả', async () => {
    const deleteDatabase = vi.fn(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => request.onblocked?.(new Event('blocked') as IDBVersionChangeEvent))
      return request
    })
    await expect(createIdbStore({ deleteDatabase } as unknown as IDBFactory).destroy()).resolves.toBeUndefined()
  })
})
