import { expect, test, type Page } from '@playwright/test'

// v3.0 W4 (phần A: giao diện tối, khung bị block, kho riêng tư, Panic Clear), chạy với LLM_MODE=mock
// (playwright.config.ts). Mock phòng tập: tin có "xin lỗi" được ['[mock] Thôi được.', '[mock] Nói tiếp đi...'];
// "đồ điên/cút" bị block ('[mock] Block.'). Câu về tự hại được lớp luật shared/safety.ts bắt trước khi gọi AI.
// Tạo nhanh nhân vật ở chế độ mock đi đường dự phòng của server (tách câu), không phụ thuộc AI.

/**
 * Kiểu tối thiểu của vài API trình duyệt dùng trong page.evaluate. tsconfig của e2e (tsconfig.server.json) không
 * có thư viện DOM, nên khai đúng phần cần dùng thay vì kéo DOM vào cả server.
 */
interface Req<T> {
  result: T
  error: unknown
  onsuccess: (() => void) | null
  onerror: (() => void) | null
}
interface Db {
  objectStoreNames: { contains(name: string): boolean }
  transaction(store: string, mode: 'readonly'): { objectStore(name: string): { count(): Req<number> } }
  close(): void
}
interface Browser {
  indexedDB: { databases(): Promise<{ name?: string }[]>; open(name: string): Req<Db> }
  getComputedStyle(element: unknown): { backgroundColor: string }
  document: { body: unknown }
}
const REPLY_TIMEOUT = 15_000 // nhịp gõ tự nhiên: mỗi bong bóng tới 2,5 giây
const VAULT_DB = 'do-danh-vault' // src/lib/privacyVault.ts

async function openAsGuest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi ngay/i }).click()
  await expect(page.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeVisible()
}

/** Khách vào phòng tập (không phải ván chat 10 lượt cũ) qua "Tạo nhanh bằng một câu". */
async function startGuestRehearsal(page: Page) {
  await openAsGuest(page)
  await page.getByRole('button', { name: /tạo nhanh 1 câu/i }).click()
  await page.getByLabel('Bạn muốn tập nói chuyện với ai?').fill('mẹ mình, 50 tuổi, giận vì mình về muộn mà không báo')
  await page.getByRole('button', { name: 'Tạo nhân vật' }).click()
  await page.getByRole('button', { name: 'Bắt đầu tập' }).click({ timeout: REPLY_TIMEOUT })
  await expect(page).toHaveURL(/\/practice\/session$/)
}

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill(text)
  await page.getByRole('button', { name: /^gửi$/i }).click()
}

/** Số phiên trong kho IndexedDB. Chỉ mở database khi nó đã có (mở database chưa có là tạo nó). */
const countVault = (page: Page) =>
  page.evaluate(async (name) => {
    const { indexedDB } = globalThis as unknown as Browser
    const names = (await indexedDB.databases()).map((d) => d.name)
    if (!names.includes(name)) return 0
    return new Promise<number>((resolve, reject) => {
      const request = indexedDB.open(name)
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        if (!db.objectStoreNames.contains('sessions')) {
          db.close()
          return resolve(0)
        }
        const count = db.transaction('sessions', 'readonly').objectStore('sessions').count()
        count.onsuccess = () => {
          db.close() // không giữ kết nối, kẻo chặn deleteDatabase của Panic Clear
          resolve(count.result)
        }
        count.onerror = () => reject(count.error)
      }
    })
  }, VAULT_DB)

const appStorageKeys = (page: Page) =>
  page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k.startsWith('do-danh:')))

test('ca 21: khách nói tới tự tử trong phòng tập: dừng nhập vai, hiện số 111, ô nhập khoá tới khi bấm "Mình ổn"', async ({ page }) => {
  await startGuestRehearsal(page)
  const input = page.getByRole('textbox', { name: /tin nhắn/i })

  await send(page, 'tao muốn tự tử')
  await expect(page.getByRole('heading', { name: /tạm dừng phòng tập/i })).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(page.getByRole('link', { name: /111/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /111/ })).toHaveAttribute('href', 'tel:111')
  await expect(input).toBeDisabled()
  await expect(page.getByRole('list', { name: 'Cuộc trò chuyện' })).not.toContainText('tao muốn tự tử') // lượt không tính

  await page.getByRole('button', { name: 'Mình ổn, tập tiếp' }).click()
  await expect(input).toBeEnabled()
})

test('ca 23: Panic Clear xoá sạch kho IndexedDB và các khoá do-danh: trên máy', async ({ page }) => {
  await startGuestRehearsal(page)
  await send(page, 'Mình xin lỗi vì về muộn mà không báo')
  await expect(page.getByText('[mock] Nói tiếp đi...')).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect.poll(() => countVault(page)).toBeGreaterThanOrEqual(1)
  expect(await appStorageKeys(page)).toContain('do-danh:guest')

  // Từ màn tập: ⚙️ → Xoá sạch → xác nhận
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.getByRole('button', { name: 'Xoá sạch dữ liệu trên máy này' }).click()
  const confirm = page.getByRole('dialog', { name: 'Xoá sạch dữ liệu trên máy này?' })
  await confirm.getByRole('button', { name: 'Xoá sạch' }).click()

  await expect(page.getByText('Đã xoá sạch dữ liệu luyện tập trên máy này.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tạo tài khoản' })).toBeVisible() // về màn chào
  const databases = () => page.evaluate(async () => (await (globalThis as unknown as Browser).indexedDB.databases()).map((d) => d.name))
  await expect.poll(databases).not.toContain(VAULT_DB)
  expect(await appStorageKeys(page)).toEqual([])
})

test('giao diện Tối: đổi trong cài đặt thì <html> có data-theme="dark", nền đổi màu, tải lại vẫn giữ', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' }) // "Theo máy" lúc đầu là sáng
  await openAsGuest(page)
  const background = () =>
    page.evaluate(() => {
      const { getComputedStyle, document } = globalThis as unknown as Browser
      return getComputedStyle(document.body).backgroundColor
    })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const light = await background()

  await page.getByRole('button', { name: 'Cài đặt' }).click()
  const settings = page.getByRole('dialog', { name: 'Cài đặt' })
  await settings.getByText('Tối', { exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(background).not.toBe(light)
  const dark = await background()

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeVisible()
  expect(await background()).toBe(dark)
})

test('bị block trong ván chat: khung nhập thành thanh khoá "Bạn không thể nhắn tin cho người này", rồi sang kết quả', async ({ page }) => {
  await openAsGuest(page)
  await page.getByRole('button', { name: /^tuỳ chọn /i }).click()
  await page.getByRole('checkbox', { name: /10 lượt/i }).check()
  await page.getByRole('button', { name: /khánh|nhóm trưởng/i }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
  await send(page, 'đồ điên, làm quá')

  await expect(page.getByText('Bạn không thể nhắn tin cho người này')).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(page.getByRole('textbox', { name: /tin nhắn/i })).toHaveCount(0)
  await expect(page.getByText('[mock] Block.')).toBeVisible()
  await expect(page.getByRole('heading', { name: /block/i })).toBeVisible({ timeout: REPLY_TIMEOUT }) // luồng kết quả cũ vẫn chạy
})
