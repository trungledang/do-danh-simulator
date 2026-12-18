// W4 (F65): Panic Clear. Xoá mọi thứ app để lại trong trình duyệt này: kho IndexedDB và các khoá `do-danh:`
// trong localStorage, sessionStorage. Không đụng cookie phiên đăng nhập (httpOnly, do server giữ): đó không phải dữ
// liệu luyện tập trên máy, muốn rời tài khoản thì đăng xuất.
import { privacyVault, type Vault } from './privacyVault'

export const APP_STORAGE_PREFIX = 'do-danh:'

/** Xoá các khoá của app (tiền tố `do-danh:`), giữ khoá của trang khác cùng địa chỉ. Trả về khoá đã xoá. */
export function clearAppStorage(storages: readonly Storage[]): string[] {
  const removed: string[] = []
  for (const storage of storages) {
    try {
      const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => k?.startsWith(APP_STORAGE_PREFIX) ?? false)
      keys.forEach((k) => storage.removeItem(k))
      removed.push(...keys)
    } catch {
      // trình duyệt chặn storage: không có gì để xoá
    }
  }
  return removed
}

function browserStorages(): Storage[] {
  const out: Storage[] = []
  try {
    out.push(localStorage, sessionStorage)
  } catch {
    // chế độ chặn storage
  }
  return out
}

/**
 * Xoá storage trước (luôn làm được), rồi xoá hẳn database của kho. Kho xoá lỗi thì ném lỗi sau khi storage đã
 * sạch, để màn báo đúng phần chưa xoá được.
 */
export async function panicClear({ vault = privacyVault, storages = browserStorages() }: { vault?: Pick<Vault, 'clear'>; storages?: readonly Storage[] } = {}): Promise<void> {
  clearAppStorage(storages)
  await vault.clear()
}
