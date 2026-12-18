import { existsSync, readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { expect, type Locator, type Page } from '@playwright/test'
import { MAIL_OUTBOX } from '../playwright.config'
import type { GameSettings } from '../shared/contract'

/** Mã 6 số mới nhất gửi tới địa chỉ này, '' nếu chưa có (như e2e/account.spec.ts) */
export function readLastCode(email: string): string {
  const mails = existsSync(MAIL_OUTBOX) ? readFileSync(MAIL_OUTBOX, 'utf8').trim().split('\n') : []
  const last = mails.map((line) => JSON.parse(line) as { to: string; subject: string }).findLast((mail) => mail.to === email)
  return /\d{6}/.exec(last?.subject ?? '')?.[0] ?? ''
}

/** Đăng ký tài khoản mới qua hộp thư giả rồi về màn chọn kịch bản. */
export async function signUp(page: Page): Promise<void> {
  const email = `e2e-w2-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
  await page.goto('/')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await page.getByLabel('Tên hiển thị').fill('Phở Bò')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau-123')
  await page.getByRole('button', { name: 'Gửi mã xác nhận' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra email' })).toBeVisible()
  await expect.poll(() => readLastCode(email)).toMatch(/^\d{6}$/)
  await page.getByLabel('Mã 6 số').fill(readLastCode(email))
  await expect(page.getByRole('heading', { name: 'Hoặc tập nhanh với tình huống mẫu' })).toBeVisible()
}

/** Ảnh PNG trắng w×h dựng bằng zlib, để thử nhập ảnh mà không cần file mẫu trong repo. */
export function whitePng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, crc])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // 8 bit mỗi kênh
  header[9] = 2 // RGB
  const rowLength = width * 3 + 1
  const raw = Buffer.alloc(rowLength * height, 0xff)
  for (let y = 0; y < height; y++) raw[y * rowLength] = 0 // mỗi dòng bắt đầu bằng kiểu lọc 0
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

/** Khoá localStorage mà app đọc (src/lib/theme.ts SETTINGS_KEY, src/lib/guestChoice.ts, TUTORIAL_SEEN_KEY trong src/App.tsx). */
export const STORAGE_KEYS = { settings: 'do-danh:settings', guest: 'do-danh:guest', tutorialSeen: 'do-danh:tutorial-seen' } as const

/**
 * Gieo sẵn trạng thái trên máy trước khi trang chạy: đã chọn chơi khách, đã xem hướng dẫn, và cài đặt (dạng
 * shared/settings.ts parseSettings đọc). Chỉ ghi khi khoá còn trống, nên đổi trong bảng Cài đặt rồi tải lại vẫn giữ.
 */
export async function seedLocalState(page: Page, settings: Partial<GameSettings>): Promise<void> {
  await page.addInitScript(
    ({ keys, value }) => {
      try {
        const { localStorage } = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } }
        if (localStorage.getItem(keys.settings) === null) localStorage.setItem(keys.settings, value)
        localStorage.setItem(keys.guest, '1')
        localStorage.setItem(keys.tutorialSeen, '1')
      } catch {
        // about:blank và trang lạ không có localStorage của app: bỏ qua
      }
    },
    { keys: STORAGE_KEYS, value: JSON.stringify(settings) },
  )
}

/** Cài đặt đang lưu trên máy, đúng như app ghi (null nếu chưa có). */
export const readSavedSettings = (page: Page): Promise<unknown> =>
  page.evaluate((key) => {
    const raw = (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(key)
    return raw === null ? null : (JSON.parse(raw) as unknown)
  }, STORAGE_KEYS.settings)

/** Trang không cuộn ngang: không phần tử nào đẩy bề rộng tài liệu vượt khung nhìn. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const size = await page.evaluate(() => {
    const { document, innerWidth } = globalThis as unknown as { document: { documentElement: { scrollWidth: number } }; innerWidth: number }
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth }
  })
  expect(size.scrollWidth, `scrollWidth ${size.scrollWidth} > innerWidth ${size.innerWidth}`).toBeLessThanOrEqual(size.innerWidth)
}

/** `<html>` đúng giao diện sáng/tối và ngôn ngữ đã chọn. */
export async function expectAppearance(page: Page, theme: 'light' | 'dark', lang: 'vi' | 'en'): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
}

/** Bề rộng cột chính: phần tử cha của danh sách "Cuộc trò chuyện" (khung màn chat / phòng tập). */
export async function mainColumnWidth(conversation: Locator): Promise<number> {
  const box = await conversation.locator('xpath=..').boundingBox()
  expect(box, 'cột chính phải đang hiện').not.toBeNull()
  return box?.width ?? 0
}

/** Đặt chuỗi vào RegExp như chữ thường (tên kịch bản có dấu ngoặc kép, dấu chấm…). */
export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
