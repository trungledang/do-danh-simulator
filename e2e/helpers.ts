import { existsSync, readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { expect, type Page } from '@playwright/test'
import { MAIL_OUTBOX } from '../playwright.config'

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
  await expect(page.getByRole('heading', { name: 'Chọn kịch bản' })).toBeVisible()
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
