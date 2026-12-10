import { expect, test, type Page } from '@playwright/test'

// Chạy với LLM_MODE=mock (playwright.config.ts). Mock: tin có "xin lỗi" = lời dỗ hoàn hảo, còn lại = coi nhẹ.
// Điểm theo shared/game.ts: từ 30, dỗ hoàn hảo +19,+19,+19 (hệ số 0.8) rồi +24 → thắng ở lượt 4;
// coi nhẹ −10 mỗi lượt → 30,20,10,0 → thua ở lượt 3.

async function pickScenario(page: Page, name: RegExp) {
  await page.goto('/')
  await page.getByRole('button', { name }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30')
}

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill(text)
  await page.getByRole('button', { name: /^gửi$/i }).click()
}

test('dỗ tốt: thấy "Đã xem", chip lý do, điểm tăng, thắng sau 4 lượt', async ({ page }) => {
  await pickScenario(page, /mẹ/i)

  await send(page, 'Dạ con xin lỗi mẹ ạ')
  await expect(page.getByText('Đã xem')).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '49')
  await expect(page.getByRole('list', { name: /vì sao được\/mất điểm/i }).first()).toContainText('Nhận lỗi cụ thể')

  for (const _ of [2, 3, 4]) await send(page, 'Con xin lỗi mẹ, con sẽ sửa ngay')

  await expect(page.getByRole('heading', { name: /tha thứ/i })).toBeVisible({ timeout: 15_000 })
})

test('dỗ tệ: điểm giảm và bị block', async ({ page }) => {
  await pickScenario(page, /linh/i)

  await send(page, 'thôi mà có gì đâu')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20')
  await expect(page.getByRole('list', { name: /vì sao được\/mất điểm/i }).first()).toContainText('Coi nhẹ chuyện')

  await send(page, 'làm quá thế')
  await send(page, 'thôi đi ngủ đây')

  await expect(page.getByRole('heading', { name: /block/i })).toBeVisible({ timeout: 15_000 })
})

test('tin rỗng thì không gửi được', async ({ page }) => {
  await pickScenario(page, /thầy/i)
  await expect(page.getByRole('button', { name: /^gửi$/i })).toBeDisabled()
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill('   ')
  await expect(page.getByRole('button', { name: /^gửi$/i })).toBeDisabled()
})

// Bật khi PR nối HintPanel vào ChatScreen merge (issue #4).
test.fixme('Quân sư: gợi ý điền vào ô nhập, không tính lượt', async ({ page }) => {
  await pickScenario(page, /cô phượng|chủ trọ/i)
  await page.getByRole('button', { name: /hỏi quân sư/i }).click()
  await page.getByRole('button', { name: /dùng câu này/i }).click()
  await expect(page.getByRole('textbox', { name: /tin nhắn/i })).toHaveValue(/\S/)
  await expect(page.getByText(/lượt 0\/10/i)).toBeVisible()
})
