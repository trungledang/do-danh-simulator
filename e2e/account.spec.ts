import { existsSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { MAIL_OUTBOX } from '../playwright.config'

/** Mã 6 số mới nhất gửi tới địa chỉ này, '' nếu chưa có */
function readLastCode(email: string): string {
  const mails = existsSync(MAIL_OUTBOX) ? readFileSync(MAIL_OUTBOX, 'utf8').trim().split('\n') : []
  const last = mails.map((line) => JSON.parse(line) as { to: string; subject: string }).findLast((mail) => mail.to === email)
  return /\d{6}/.exec(last?.subject ?? '')?.[0] ?? ''
}

// v3.0 W1: gửi y hệt một câu nhiều lần bị tính là lặp ý, nên từ lượt 2 dỗ bằng câu khác (mock vẫn thấy "xin lỗi").
const MORE_APOLOGIES = ['Mẹ ơi con xin lỗi, tối nay con học bù', 'Con thương mẹ, con xin lỗi vì làm mẹ buồn', 'Con xin lỗi, từ mai con tự giác hơn']

async function playTurns(page: Page, text: string, count: number) {
  for (let turn = 1; turn <= count; turn++) {
    await page.getByRole('textbox', { name: /tin nhắn/i }).fill(turn === 1 ? text : MORE_APOLOGIES[(turn - 2) % MORE_APOLOGIES.length])
    await page.getByRole('button', { name: /^gửi$/i }).click()
    if (turn < count) await expect(page.getByText(`Lượt ${turn}/10`)).toBeVisible()
  }
}

test('khách chơi hết một ván: không tạo ván trên server, không có cookie phiên', async ({ page, context }) => {
  const savedGameCalls: string[] = []
  page.on('request', (req) => {
    if (/\/api\/(games|me\/|auth)/.test(req.url())) savedGameCalls.push(req.url())
  })
  await page.goto('/')
  await page.getByRole('button', { name: /chơi ngay/i }).click()
  await page.getByRole('button', { name: /^tuỳ chọn /i }).click()
  await page.getByRole('checkbox', { name: /10 lượt/i }).check()
  await page.getByRole('button', { name: /mẹ/i }).click()
  await playTurns(page, 'Con xin lỗi mẹ, con sẽ sửa ngay', 4)
  await expect(page.getByRole('heading', { name: /tha thứ/i })).toBeVisible({ timeout: 15_000 })
  expect(savedGameCalls).toEqual([])
  expect(await context.cookies()).toEqual([])
})

test('tài khoản: đăng ký, thắng một ván, tải lại, đăng xuất, đăng nhập lại, xoá tài khoản', async ({ page }) => {
  test.slow() // băm mật khẩu cố ý chậm, và đây là luồng dài nhất
  const email = `e2e-${Date.now()}@example.com`
  const password = 'matkhau-123'
  const openProfile = () => page.getByRole('button', { name: 'Hồ sơ của Phở Bò' }).click()
  const logIn = async () => {
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  }

  await page.goto('/')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await page.getByLabel('Tên hiển thị').fill('Phở Bò')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Gửi mã xác nhận' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra email' })).toBeVisible()
  await expect.poll(() => readLastCode(email)).toMatch(/^\d{6}$/)
  await page.getByLabel('Mã 6 số').fill(readLastCode(email))

  // Tải lại giữa ván: vẫn đăng nhập, vẫn đúng ván
  await page.getByRole('button', { name: /^tuỳ chọn /i }).click()
  await page.getByRole('checkbox', { name: /10 lượt/i }).check()
  await page.getByRole('button', { name: /mẹ thấy điểm/i }).click()
  await playTurns(page, 'Con xin lỗi mẹ', 1)
  await expect(page.getByText('Lượt 1/10')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Lượt 1/10')).toBeVisible()
  for (const _ of [2, 3, 4]) {
    await page.getByRole('textbox', { name: /tin nhắn/i }).fill('Con xin lỗi mẹ, con sẽ sửa ngay')
    await page.getByRole('button', { name: /^gửi$/i }).click()
  }
  await expect(page.getByRole('region', { name: 'Huy hiệu mới' })).toContainText('Lần đầu được tha', { timeout: 15_000 })

  await page.getByRole('button', { name: 'Chọn kịch bản khác' }).click()
  await openProfile()
  await expect(page.getByRole('region', { name: 'Ván gần đây' })).toContainText('Được tha')

  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await logIn()
  await openProfile()
  await expect(page.getByRole('region', { name: 'Ván gần đây' })).toContainText('Mẹ')

  await page.getByRole('button', { name: 'Xoá tài khoản' }).click()
  await page.getByLabel('Mật khẩu hiện tại').fill(password)
  await page.getByRole('button', { name: 'Xoá vĩnh viễn' }).click()
  await expect(page).toHaveURL(/\/welcome$/)
  await logIn()
  await expect(page.getByRole('alert')).toContainText(/sai email hoặc mật khẩu/i)
})

test('cài đặt giữ nguyên sau khi tải lại trang', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi ngay/i }).click()
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.locator('label', { hasText: 'Lớn' }).click()
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large')
})
