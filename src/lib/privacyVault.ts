// W4 (F65): kho riêng tư trên máy. Phiên tập không lưu vào tài khoản (khách, hoặc "không lưu") được chép vào
// IndexedDB của trình duyệt này để đọc lại, quá `localTtlHours` thì tự xoá. Server không biết gì về kho này.
// Không giữ token hay trí nhớ của phiên: chỉ là bản chép để đọc, không mở tiếp được (token server chỉ sống 24 giờ).
import type { ChatLang, ChatMessage, GameSettings, RehearsalChannel, RehearsalMode, RehearsalStatus } from '../../shared/contract'
import type { ReasonCode } from '../../shared/reasonCodes'
import { readSavedSettings } from './theme'

export const VAULT_DB_NAME = 'do-danh-vault'
const STORE_NAME = 'sessions'
const HOUR_MS = 3_600_000
const NOT_CREATED = 'Kho trên máy chưa được tạo'

export interface VaultTurn {
  user: string
  /** kênh email: tiêu đề thư của người chơi và thư trả lời */
  subject?: string
  replySubject?: string
  replies: string[]
  delta: number
  reasonCodes: ReasonCode[]
}

export interface VaultEntry {
  /** một phiên tập trên màn (mỗi lần mở phòng tập một id) */
  id: string
  /** lần ghi gần nhất, ms */
  savedAt: number
  partnerName: string
  avatar?: string
  channel: RehearsalChannel
  chatLang: ChatLang
  mode: RehearsalMode
  status: RehearsalStatus
  score: number
  opening: string
  /** đoạn chat thật đã nhập làm bối cảnh (7A) */
  context?: ChatMessage[]
  turns: VaultTurn[]
}

/** Lớp lưu trữ tối thiểu: IndexedDB trong trình duyệt, bộ nhớ trong test (jsdom không có IndexedDB). */
export interface VaultStore {
  getAll(): Promise<VaultEntry[]>
  put(entry: VaultEntry): Promise<void>
  remove(ids: readonly string[]): Promise<void>
  /** xoá sạch cả kho; IndexedDB thì xoá hẳn database */
  destroy(): Promise<void>
}

export function createMemoryStore(): VaultStore {
  const entries = new Map<string, VaultEntry>()
  return {
    getAll: async () => [...entries.values()].map((e) => structuredClone(e)),
    put: async (entry) => void entries.set(entry.id, structuredClone(entry)),
    remove: async (ids) => ids.forEach((id) => entries.delete(id)),
    destroy: async () => entries.clear(),
  }
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const committed = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

export function createIdbStore(factory: IDBFactory, name: string = VAULT_DB_NAME): VaultStore {
  let opening: Promise<IDBDatabase> | null = null
  /** vừa Xoá sạch: đọc hay dọn không được mở (tức là tạo lại) database rỗng, chỉ lần ghi tới mới tạo lại */
  let isDestroyed = false

  /**
   * Mở ở version hiện có. Chưa có database: lần ghi thì tạo bản 1; lần đọc thì huỷ việc tạo (chỉ mở app không để
   * lại database nào). Có database mà thiếu store (bị tạo dở) thì nâng version để tạo.
   */
  function openAt(canCreate: boolean, version?: number): Promise<IDBDatabase> {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = version === undefined ? factory.open(name) : factory.open(name, version)
      request.onupgradeneeded = (event) => {
        if (event.oldVersion === 0 && !canCreate) {
          request.transaction?.abort()
          return
        }
        if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const next = db.version + 1
          db.close()
          openAt(canCreate, next).then(resolve, reject)
          return
        }
        db.onversionchange = () => {
          db.close() // tab khác bấm Xoá sạch: nhả kết nối để nó xoá được, lần dùng sau mở lại
          opening = null
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error ?? new Error(NOT_CREATED))
    })
  }

  /** Mở (và nhớ kết nối). Đọc khi chưa có database thì ra null, không tạo. */
  async function open(canCreate: boolean): Promise<IDBDatabase | null> {
    opening ??= openAt(canCreate).catch((err: unknown) => {
      opening = null
      throw err
    })
    try {
      return await opening
    } catch (err) {
      const isAborted = err instanceof DOMException && err.name === 'AbortError'
      if (isAborted && !canCreate) return null
      if (isAborted) return open(true) // một lần đọc chạy song song vừa huỷ việc tạo; giờ là lần ghi, tạo thật
      throw err
    }
  }

  async function write(run: (store: IDBObjectStore) => void): Promise<void> {
    isDestroyed = false
    const db = await open(true)
    if (!db) throw new Error(NOT_CREATED)
    const tx = db.transaction(STORE_NAME, 'readwrite')
    run(tx.objectStore(STORE_NAME))
    await committed(tx)
  }

  return {
    async getAll() {
      if (isDestroyed) return []
      const db = await open(false)
      if (!db) return [] // chưa từng lưu phiên nào trên máy này
      return done(db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll() as IDBRequest<VaultEntry[]>)
    },
    put: (entry) => write((store) => store.put(entry)),
    remove: async (ids) => {
      if (!isDestroyed) await write((store) => ids.forEach((id) => store.delete(id)))
    },
    async destroy() {
      isDestroyed = true
      const pending = opening
      opening = null
      if (pending) (await pending.catch(() => null))?.close() // còn kết nối mở thì deleteDatabase bị chặn
      await new Promise<void>((resolve, reject) => {
        const request = factory.deleteDatabase(name)
        request.onsuccess = () => resolve()
        request.onerror = () => reject(request.error)
        // onblocked: tab khác còn mở kết nối; trình duyệt xoá ngay khi tab đó đóng kết nối (onversionchange ở trên)
        request.onblocked = () => resolve()
      })
    },
  }
}

export const isExpired = (entry: Pick<VaultEntry, 'savedAt'>, ttlHours: number, now: number): boolean => now - entry.savedAt >= ttlHours * HOUR_MS

interface VaultOptions {
  store: VaultStore
  /** hạn giữ hiện tại (cài đặt localTtlHours), đọc lại mỗi lần dùng */
  getTtlHours: () => GameSettings['localTtlHours']
  now?: () => number
}

export type Vault = ReturnType<typeof createVault>

export function createVault({ store, getTtlHours, now = Date.now }: VaultOptions) {
  async function purge(): Promise<number> {
    const at = now()
    const expired = (await store.getAll()).filter((e) => isExpired(e, getTtlHours(), at)).map((e) => e.id)
    if (expired.length > 0) await store.remove(expired)
    return expired.length
  }

  return {
    /** xoá các phiên quá hạn; gọi khi mở app, khi đổi hạn giữ, và sau mỗi lần ghi */
    purge,
    async save(entry: Omit<VaultEntry, 'savedAt'>): Promise<void> {
      await store.put({ ...entry, savedAt: now() })
      await purge()
    },
    /** các phiên còn hạn, mới nhất trước */
    async list(): Promise<VaultEntry[]> {
      await purge()
      return (await store.getAll()).sort((a, b) => b.savedAt - a.savedAt)
    },
    /** Panic Clear: xoá sạch cả kho */
    clear: () => store.destroy(),
  }
}

/** Kho dùng trong app: IndexedDB nếu trình duyệt có, không thì bộ nhớ (mất khi tải lại trang). */
export const privacyVault: Vault = createVault({
  store: typeof indexedDB === 'undefined' ? createMemoryStore() : createIdbStore(indexedDB),
  getTtlHours: () => readSavedSettings().localTtlHours,
})

/** id cho một phiên trên màn */
export const newVaultId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
