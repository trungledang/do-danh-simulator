import { expect, test } from '@playwright/test'

// F74 + F75 với LLM_MODE=mock: khách chọn "Nói chuyện khó" qua thư, rồi đưa thư vừa tập sang bản nháp.
const REPLY_TIMEOUT = 15_000

test('khách tập nói chuyện khó qua thư, đưa thư sang bản nháp, sửa, lỡ đóng rồi mở lại vẫn còn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: /chơi với tư cách khách/i }).click()
  await page.getByRole('button', { name: /tạo nhanh 1 câu/i }).click()
  await page.getByLabel('Bạn muốn tập nói chuyện với ai?').fill('chị Hoa, sếp mình, giận vì mình từ chối làm cuối tuần')
  await page.getByRole('button', { name: 'Tạo nhân vật' }).click()
  await page.getByText('Nói chuyện khó', { exact: true }).click({ timeout: REPLY_TIMEOUT })
  await page.getByText(/^Email/).click()
  await page.screenshot({ path: 'test-results/screenshots/goal-picker-390.png', animations: 'disabled', fullPage: true })
  await page.getByRole('button', { name: 'Bắt đầu tập' }).click()

  await expect(page.getByRole('progressbar', { name: 'Điểm giao tiếp' })).toBeVisible()
  await page.getByLabel(/tiêu đề/i).fill('Về lịch cuối tuần này')
  const body = 'Em hiểu dự án đang gấp. Cuối tuần này em không làm được, em có thể xong vào chiều thứ Hai.'
  await page.getByRole('textbox', { name: /nội dung|thân thư/i }).fill(body)
  await page.getByRole('button', { name: /gửi/i }).last().click()
  await expect(page.getByText(/\[mock\]/).first()).toBeVisible({ timeout: REPLY_TIMEOUT })

  await page.getByRole('button', { name: /công cụ/i }).click()
  await page.getByRole('button', { name: /sửa và chép câu vừa tập/i }).click()
  const sheet = page.getByRole('dialog', { name: 'Kiểm tra tin trước khi gửi' })
  await expect(sheet.getByText('Về lịch cuối tuần này')).toBeVisible()
  const draft = sheet.getByLabel('Tin bạn định gửi')
  await expect(draft).toHaveValue(body)
  await draft.fill('Em xin không làm cuối tuần này ạ.')
  await page.screenshot({ path: 'test-results/screenshots/draft-390.png', animations: 'disabled' })
  expect(await page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true)

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: /công cụ/i }).click()
  await page.getByRole('button', { name: /sửa và chép câu vừa tập/i }).click()
  await expect(draft).toHaveValue('Em xin không làm cuối tuần này ạ.')
})
