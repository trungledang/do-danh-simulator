import { expect, test, type Page } from '@playwright/test'

// v3.0 W3, chạy với LLM_MODE=mock (playwright.config.ts). Mock phòng tập: thư có "xin lỗi" là lời xin lỗi
// trọn vẹn (kênh email ở độ khó vừa: 30 → 75, thư thứ hai thắng). Luật X-Ray tô đỏ câu có "anh cũng có lỗi",
// "cũng tại", "ai bảo" (đổ lỗi). Thư trả lời bắt đầu bằng "[mock]", tiêu đề "Re: " + tiêu đề của người chơi.
// Mock /api/presend: có "xin lỗi" → 'good' (có câu đỏ thì 'mixed'), còn lại → 'risky'; forecast và hai bản
// sửa đều bắt đầu bằng "[mock]".

const REPLY_TIMEOUT = 15_000 // nhịp "đang viết thư…" tới 2,5 giây, cộng thời gian server

async function openAsGuest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi ngay/i }).click()
  await expect(page.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeVisible()
}

async function sendLetter(page: Page, subject: string, body: string) {
  await page.getByLabel('Tiêu đề', { exact: true }).fill(subject)
  await page.getByLabel('Nội dung thư').fill(body)
  await page.getByRole('button', { name: 'Gửi thư', exact: true }).click()
}

test('khách viết tâm thư cho Mẹ: câu đổ lỗi ở đoạn 2 bị tô đỏ, thư trả lời "Re:", thư thứ hai được tha thứ', async ({ page }) => {
  await openAsGuest(page)
  await page.getByRole('button', { name: /^tuỳ chọn /i }).click()
  await page.getByRole('radio', { name: 'Vừa' }).click() // Mẹ vốn là độ khó vừa, chọn rõ cho chắc
  await page.getByText('Email', { exact: true }).click()
  await page.getByRole('button', { name: /mẹ/i }).click()
  await expect(page).toHaveURL(/\/practice\/session$/)
  await expect(page.getByText('Còn 3/3 bức thư')).toBeVisible()
  await expect(page.getByRole('article', { name: /^Thư của .+: Thư mở đầu$/ })).toBeVisible()

  await sendLetter(page, 'Em xin lỗi chuyện tối qua', 'Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.')

  const reply = page.getByRole('article', { name: /^Thư của .+: Re: Em xin lỗi chuyện tối qua$/ })
  await expect(reply).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(reply).toContainText('[mock]')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75')
  await expect(page.getByText('Còn 2/3 bức thư')).toBeVisible()

  const mine = page.getByRole('article', { name: 'Thư của bạn: Em xin lỗi chuyện tối qua' })
  const red = mine.getByRole('button', { name: /^Đỏ, .*anh cũng có lỗi vì không nhắc em/ })
  await expect(red).toHaveAttribute('data-tone', 'red')
  await red.click()
  const sheet = page.getByRole('dialog', { name: 'Soi câu này' })
  await expect(sheet).toContainText('Nhưng mà anh cũng có lỗi vì không nhắc em.')
  await sheet.getByRole('button', { name: 'Đóng' }).click()
  await expect(sheet).toBeHidden()

  // Tiêu đề thư sau được điền sẵn "Re: …"; vẫn đặt một tiêu đề rõ cho thư thứ hai.
  await expect(page.getByLabel('Tiêu đề', { exact: true })).toHaveValue('Re: Em xin lỗi chuyện tối qua')
  await sendLetter(page, 'Mai em đón anh lúc 6 giờ', 'Em xin lỗi lần nữa.\n\nMai em đón anh lúc 6 giờ, có gì em nhắn trước.')
  await expect(page.getByRole('heading', { name: /đã nguôi rồi/i })).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(page.getByLabel('Nội dung thư')).toBeDisabled()
})

test('khách kiểm tra tin trước khi gửi: câu coi nhẹ bị báo dễ làm tệ hơn, câu xin lỗi nên gửi và dùng được bản sửa', async ({ page }) => {
  await openAsGuest(page)
  await page.getByRole('button', { name: /kiểm tra tin nháp/i }).click()
  await expect(page).toHaveURL(/\/practice\/presend$/)
  const draft = page.getByLabel('Tin bạn định gửi')
  const check = page.getByRole('button', { name: 'Kiểm tra', exact: true })

  await draft.fill('thôi mà có gì đâu')
  await check.click()
  const risky = page.getByRole('region', { name: 'Dễ làm chuyện tệ hơn', exact: true })
  await expect(risky).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(risky).toContainText('[mock]')

  await draft.fill('Em xin lỗi vì về muộn, mai em đón anh lúc 6 giờ nhé')
  await check.click()
  const good = page.getByRole('region', { name: 'Nên gửi', exact: true })
  await expect(good).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(good).toContainText('[mock]')
  const suggestions = page.getByRole('article', { name: /^Bản sửa \d$/ })
  await expect(suggestions).toHaveCount(2)
  await expect(suggestions.first()).toContainText('[mock] Bản sửa')

  const first = page.getByRole('article', { name: 'Bản sửa 1' })
  const text = (await first.locator('p').first().textContent())?.trim() ?? ''
  expect(text).toMatch(/^\[mock\] Bản sửa/)
  await first.getByRole('button', { name: 'Dùng bản này' }).click()
  await expect(draft).toHaveValue(text)
})
