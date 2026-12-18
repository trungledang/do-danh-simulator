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

/**
 * IndexedDB giả, đủ cho createIdbStore: open (tạo, nâng version, huỷ việc tạo), store theo keyPath id,
 * put/getAll/delete trong transaction, deleteDatabase. Sự kiện bắn bất đồng bộ như trình duyệt.
 */
function fakeIndexedDb() {
  const databases = new Map<string, { version: number; stores: Map<string, Map<string, unknown>> }>()
  const later = (fn: () => void) => setTimeout(fn, 0)
  const asRequest = <T,>(extra: object = {}) => ({ result: undefined as T, error: null as DOMException | null, ...extra }) as unknown as IDBRequest<T> & IDBOpenDBRequest

  function connection(name: string) {
    const data = databases.get(name)!
    const db = {
      get version() {
        return data.version
      },
      objectStoreNames: { contains: (store: string) => data.stores.has(store) },
      createObjectStore: (store: string) => data.stores.set(store, new Map()),
      close: vi.fn(),
      transaction(storeName: string) {
        const rows = data.stores.get(storeName)
        if (!rows) throw new DOMException('không có store', 'NotFoundError')
        const tx = { oncomplete: null as null | (() => void), onerror: null, onabort: null, objectStore: () => store }
        const finish = () => later(() => tx.oncomplete?.())
        const store = {
          put: (value: { id: string }) => (rows.set(value.id, structuredClone(value)), finish()),
          delete: (id: string) => (rows.delete(id), finish()),
          getAll() {
            const request = asRequest<unknown[]>()
            later(() => {
              ;(request as { result: unknown[] }).result = [...rows.values()].map((v) => structuredClone(v))
              request.onsuccess?.(new Event('success'))
            })
            finish()
            return request
          },
        }
        return tx
      },
    }
    return db
  }

  const factory = {
    open: vi.fn((name: string, version?: number) => {
      const request = asRequest<unknown>({ transaction: null })
      later(() => {
        const existing = databases.get(name)
        const oldVersion = existing?.version ?? 0
        const target = version ?? (existing ? existing.version : 1)
        if (target > oldVersion) {
          const previous = existing && { version: existing.version, stores: new Map(existing.stores) }
          databases.set(name, { version: target, stores: existing?.stores ?? new Map() })
          let isAborted = false
          ;(request as { transaction: unknown }).transaction = { abort: () => (isAborted = true) }
          ;(request as { result: unknown }).result = connection(name)
          request.onupgradeneeded?.(Object.assign(new Event('upgradeneeded'), { oldVersion }) as IDBVersionChangeEvent)
          if (isAborted) {
            if (previous) databases.set(name, previous)
            else databases.delete(name)
            ;(request as { error: DOMException }).error = new DOMException('huỷ', 'AbortError')
            request.onerror?.(new Event('error'))
            return
          }
        }
        ;(request as { result: unknown }).result = connection(name)
        request.onsuccess?.(new Event('success'))
      })
      return request
    }),
    deleteDatabase: vi.fn((name: string) => {
      const request = asRequest<unknown>()
      later(() => {
        databases.delete(name)
        request.onsuccess?.(new Event('success'))
      })
      return request
    }),
  }
  return { factory: factory as unknown as IDBFactory, databases }
}

describe('kho IndexedDB (IndexedDB giả)', () => {
  it('ghi rồi đọc lại đúng phiên; xoá theo id', async () => {
    const { factory, databases } = fakeIndexedDb()
    const store = createIdbStore(factory)
    await store.put({ ...entry('a'), savedAt: 1 })
    await store.put({ ...entry('b'), savedAt: 2 })
    expect((await store.getAll()).map((e) => e.id).sort()).toEqual(['a', 'b'])
    await store.remove(['a'])
    expect((await store.getAll()).map((e) => e.id)).toEqual(['b'])
    expect(databases.get(VAULT_DB_NAME)?.version).toBe(1)
  })

  it('chỉ mở app (đọc, dọn hạn) không tạo database trên máy', async () => {
    const { factory, databases } = fakeIndexedDb()
    const vault = createVault({ store: createIdbStore(factory), getTtlHours: () => 24 })
    expect(await vault.list()).toEqual([])
    expect(await vault.purge()).toBe(0)
    expect(databases.has(VAULT_DB_NAME)).toBe(false)
  })

  it('Panic Clear sau khi đã lưu: đóng kết nối rồi xoá hẳn database, đọc sau đó không tạo lại', async () => {
    const { factory, databases } = fakeIndexedDb()
    const vault = createVault({ store: createIdbStore(factory), getTtlHours: () => 24 })
    await vault.save(entry('a'))
    expect(databases.has(VAULT_DB_NAME)).toBe(true)
    await vault.clear()
    expect(databases.has(VAULT_DB_NAME)).toBe(false)
    expect(await vault.list()).toEqual([])
    expect(databases.has(VAULT_DB_NAME)).toBe(false)
    await vault.save(entry('b')) // tập tiếp sau khi xoá: kho tạo lại từ đầu
    expect((await vault.list()).map((e) => e.id)).toEqual(['b'])
  })

  it('database có sẵn mà thiếu store (bị tạo dở): nâng version để tạo store rồi ghi được', async () => {
    const { factory, databases } = fakeIndexedDb()
    databases.set(VAULT_DB_NAME, { version: 1, stores: new Map() })
    const store = createIdbStore(factory)
    await store.put({ ...entry('a'), savedAt: 1 })
    expect(databases.get(VAULT_DB_NAME)?.version).toBe(2)
    expect((await store.getAll()).map((e) => e.id)).toEqual(['a'])
  })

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

  it('vừa Xoá sạch: đọc danh sách hay dọn hạn không mở lại (tức là tạo lại) database rỗng', async () => {
    const deleteDatabase = vi.fn(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => request.onsuccess?.(new Event('success')))
      return request
    })
    const open = vi.fn()
    const vault = createVault({ store: createIdbStore({ deleteDatabase, open } as unknown as IDBFactory), getTtlHours: () => 24 })
    await vault.clear()
    expect(await vault.list()).toEqual([])
    expect(await vault.purge()).toBe(0)
    expect(open).not.toHaveBeenCalled()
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
