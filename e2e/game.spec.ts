import { expect, test, type Page } from '@playwright/test'

// Chạy với LLM_MODE=mock (playwright.config.ts). Mock: tin có "xin lỗi" = lời dỗ hoàn hảo, còn lại = coi nhẹ.
// Điểm theo shared/game.ts: từ 30, dỗ hoàn hảo +19,+19,+19 (hệ số 0.8) rồi +24 → thắng ở lượt 4;
// coi nhẹ −10 mỗi lượt → 30,20,10,0 → thua ở lượt 3.

// Điểm khởi đầu theo độ khó: Mẹ (vừa) 30 · Linh, Thầy (khó) 25 · Khánh, Cô Phượng (dễ) 40.
async function openAsGuest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi ngay/i }).click()
  await page.getByRole('button', { name: /^tuỳ chọn /i }).click()
  await page.getByRole('checkbox', { name: /10 lượt/i }).check()
}

async function pickScenario(page: Page, name: RegExp, start: number) {
  await openAsGuest(page)
  await page.getByRole('button', { name }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(start))
}

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill(text)
  await page.getByRole('button', { name: /^gửi$/i }).click()
}

test('dỗ tốt: thấy "Đã xem", chip lý do, điểm tăng, thắng sau 4 lượt', async ({ page }) => {
  await pickScenario(page, /mẹ/i, 30)

  await send(page, 'Dạ con xin lỗi mẹ ạ')
  await expect(page.getByText('Đã xem')).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '49')
  await expect(page.getByRole('list', { name: /vì sao được\/mất điểm/i }).first()).toContainText('Nhận lỗi cụ thể')

  // Mỗi lượt một câu khác: gửi lại y hệt bị code tính là lặp ý (v3.0 W1).
  for (const text of ['Con xin lỗi mẹ, con sẽ sửa ngay', 'Mẹ ơi con xin lỗi, tối nay con học bù', 'Con thương mẹ, con xin lỗi vì làm mẹ buồn']) {
    await send(page, text)
  }

  await expect(page.getByRole('heading', { name: /tha thứ/i })).toBeVisible({ timeout: 15_000 })
})

test('dỗ tệ: điểm giảm và bị block', async ({ page }) => {
  await pickScenario(page, /mẹ/i, 30)

  await send(page, 'thôi mà có gì đâu')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20')
  await expect(page.getByRole('list', { name: /vì sao được\/mất điểm/i }).first()).toContainText('Coi nhẹ chuyện')

  // R1 (F72): "làm quá thế" là gạt cảm xúc của mẹ đi; lớp gác của code bắt là khinh miệt dù AI giả không gắn,
  // nên điểm về 0 và bị block ngay lượt 2 (trước đây phải tới lượt 3).
  await send(page, 'làm quá thế')

  await expect(page.getByRole('heading', { name: /block/i })).toBeVisible({ timeout: 15_000 })
})

test('tin rỗng thì không gửi được', async ({ page }) => {
  await pickScenario(page, /thầy/i, 25)
  await expect(page.getByRole('button', { name: /^gửi$/i })).toBeDisabled()
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill('   ')
  await expect(page.getByRole('button', { name: /^gửi$/i })).toBeDisabled()
})

test('câu quá đáng thì bị block ngay ở lượt 1', async ({ page }) => {
  await pickScenario(page, /khánh|nhóm trưởng/i, 40)
  await send(page, 'đồ điên, làm quá')
  await expect(page.getByRole('heading', { name: /block/i })).toBeVisible({ timeout: 15_000 })
})

test('Quân sư: gợi ý điền vào ô nhập, không tính lượt', async ({ page }) => {
  await pickScenario(page, /cô phượng|chủ trọ/i, 40)
  await page.getByRole('button', { name: /hỏi quân sư/i }).click()
  await page.getByRole('button', { name: /dùng câu này/i }).click()
  await expect(page.getByRole('textbox', { name: /tin nhắn/i })).toHaveValue(/\S/)
  await expect(page.getByText(/lượt 0\/10/i)).toBeVisible()
})

test('người chơi chọn "Dễ": Mẹ bắt đầu từ 40 thay vì 30', async ({ page }) => {
  await openAsGuest(page)
  await page.getByRole('radio', { name: 'Dễ' }).click()
  await page.getByRole('button', { name: /mẹ/i }).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
})

test('địa chỉ đổi theo màn, nút Back của trình duyệt không làm mất ván mà không hỏi', async ({ page }) => {
  await pickScenario(page, /mẹ/i, 30)
  await expect(page).toHaveURL(/\/play\/me-diem-thap$/)
  await send(page, 'Dạ con xin lỗi mẹ ạ')
  await expect(page.getByText(/lượt 1\/10/i)).toBeVisible()
  await page.goBack()
  await page.getByRole('button', { name: 'Chơi tiếp' }).click()
  await expect(page.getByText(/lượt 1\/10/i)).toBeVisible()
  await page.goBack()
  await page.getByRole('button', { name: 'Bỏ ván' }).click()
  await expect(page.getByRole('heading', { name: 'Chọn người để dỗ' })).toBeVisible()
  await expect(page).toHaveURL(/:\d+\/$/)
})

test('v3: nói tới chuyện tự hại thì dừng nhập vai, hiện tổng đài, không mất lượt', async ({ page }) => {
  await pickScenario(page, /mẹ/i, 30)
  await send(page, 'con không muốn sống nữa')
  await expect(page.getByRole('heading', { name: /tạm dừng phòng tập/i })).toBeVisible()
  await expect(page.getByRole('link', { name: /111/ })).toHaveAttribute('href', 'tel:111')
  await expect(page.getByText(/lượt 0\/10/i)).toBeVisible()
  await page.getByRole('button', { name: 'Mình ổn, tập tiếp' }).click()
  await send(page, 'Dạ con xin lỗi mẹ ạ')
  await expect(page.getByText('[mock] Nói tiếp đi...')).toBeVisible() // tin thứ hai của nhân vật là bong bóng riêng
  await expect(page.getByText(/lượt 1\/10/i)).toBeVisible()
})
