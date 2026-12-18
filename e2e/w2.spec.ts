import { expect, test, type Page } from '@playwright/test'
import { signUp, whitePng } from './helpers'

// v3.0 W2, chạy với LLM_MODE=mock (playwright.config.ts). Mock phòng tập: tin có "xin lỗi" được
// ['[mock] Thôi được.', '[mock] Nói tiếp đi...'] và cộng nhiều điểm; câu khác được '[mock] Nói vậy mà nghe được à?' và trừ ít.
// Mock nhập ảnh trả cố định: Lan đang dỗi vì bạn trả lời tin nhắn quá muộn, 3 tin (Lan, bạn, Lan).

const REPLY_TIMEOUT = 15_000 // nhịp gõ tự nhiên: mỗi bong bóng tới 2,5 giây

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill(text)
  await page.getByRole('button', { name: /^gửi$/i }).click()
}

async function createDossier(page: Page, name: string) {
  await page.getByRole('button', { name: /người quen của bạn/i }).click()
  await expect(page).toHaveURL(/\/people$/)
  await page.getByRole('button', { name: '+ Thêm người quen' }).click()
  const sheet = page.getByRole('dialog', { name: 'Thêm người quen' })
  await sheet.getByLabel('Tên hoặc cách bạn gọi').fill(name)
  await sheet.getByLabel('Thường giận vì chuyện gì').fill('mình trả lời tin nhắn quá muộn')
  await sheet.getByRole('button', { name: 'Lưu người quen' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

test('người đã đăng nhập: tạo hồ sơ, sửa, tập với người đó và chơi một lượt', async ({ page }) => {
  test.slow() // băm mật khẩu cố ý chậm
  await signUp(page)
  await createDossier(page, 'Lan')

  await page.getByRole('button', { name: 'Sửa Lan' }).click()
  const sheet = page.getByRole('dialog', { name: 'Sửa hồ sơ Lan' })
  await sheet.getByLabel('Vai trò hoặc nghề').fill('người yêu')
  await sheet.getByText('Thẳng thắn').click()
  await sheet.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('listitem').filter({ hasText: 'Lan' })).toContainText('người yêu')

  await page.getByRole('button', { name: 'Tập với Lan' }).click()
  await expect(page).toHaveURL(/\/practice\/session\/[\w-]+$/)
  await expect(page.getByRole('heading', { name: 'Lan', exact: true })).toBeVisible()
  await expect(page.getByText(/kiên nhẫn 10\/12/i)).toBeVisible()
  await send(page, 'Mình xin lỗi vì trả lời muộn')
  await expect(page.getByText('[mock] Nói tiếp đi...')).toBeVisible({ timeout: REPLY_TIMEOUT })
  await expect(page.getByRole('list', { name: /vì sao được\/mất điểm/i }).first()).toBeVisible()
})

test('khách nhập ảnh chụp: che ảnh, thẻ xác nhận, Đổi vai, vào phòng tập và chơi một lượt', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi với tư cách khách/i }).click()
  await page.getByRole('button', { name: /nhập ảnh chụp chat/i }).click()
  await expect(page).toHaveURL(/\/practice\/import$/)
  await expect(page.getByText('Ảnh chỉ gửi qua AI để đọc ngữ cảnh, không lưu trên server của Dỗ Dành.')).toBeVisible()

  await page.getByLabel('Chọn ảnh chụp đoạn chat').setInputFiles({ name: 'chat.png', mimeType: 'image/png', buffer: whitePng(120, 240) })
  const canvas = page.getByRole('img', { name: /ảnh chụp đoạn chat/i })
  await expect(canvas).toBeVisible()
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.05)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.15, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByText('Đã che 1 chỗ.')).toBeVisible()

  await page.getByRole('button', { name: 'Gửi ảnh đã che' }).click()
  const sheet = page.getByRole('dialog', { name: 'AI đọc được gì?' })
  await expect(sheet.getByRole('region', { name: 'AI hiểu' })).toContainText('AI hiểu: Lan đang dỗi vì bạn trả lời tin nhắn quá muộn.')
  const first = sheet.getByRole('listitem').filter({ hasText: 'Sao giờ mới trả lời?' })
  const second = sheet.getByRole('listitem').filter({ hasText: 'Xin lỗi, hôm nay mình bận quá' })
  await expect(first).toHaveAttribute('data-speaker', 'partner')
  await expect(second).toHaveAttribute('data-speaker', 'user')

  await sheet.getByRole('button', { name: '⇄ Đổi vai' }).click()
  await expect(first).toHaveAttribute('data-speaker', 'user')
  await expect(second).toHaveAttribute('data-speaker', 'partner')

  await sheet.getByRole('button', { name: 'Vào phòng tập' }).click()
  await expect(page).toHaveURL(/\/practice\/session$/)
  // Sau khi đổi vai, tin cuối của đối phương là câu mở đầu
  const chat = page.getByRole('list', { name: 'Cuộc trò chuyện' })
  await expect(chat).toContainText('Xin lỗi, hôm nay mình bận quá')
  await send(page, 'Mình xin lỗi, mai mình nhắn sớm hơn nhé')
  await expect(page.getByText('[mock] Thôi được.')).toBeVisible({ timeout: REPLY_TIMEOUT })
})

test('phiên có lưu: chơi 2 lượt, thử câu khác ở lượt 1, so sánh hai nhánh', async ({ page }) => {
  test.slow()
  await signUp(page)
  await createDossier(page, 'Lan')
  await page.getByRole('button', { name: 'Tập với Lan' }).click()
  await expect(page).toHaveURL(/\/practice\/session\/[\w-]+$/)

  await page.getByRole('button', { name: 'Công cụ tập' }).click()
  await page.getByRole('button', { name: /Sổ tay của bạn/ }).click()
  const notebook = page.getByRole('dialog', { name: 'Sổ tay' })
  await expect(notebook).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(notebook).toBeHidden()
  await send(page, 'thôi mà')
  await expect(page.getByText('[mock] Nói vậy mà nghe được à?')).toBeVisible({ timeout: REPLY_TIMEOUT })
  await send(page, 'Mình xin lỗi nhé')
  await expect(page.getByText('[mock] Nói tiếp đi...')).toBeVisible({ timeout: REPLY_TIMEOUT })

  await page.getByText('thôi mà', { exact: true }).hover()
  await page.getByRole('button', { name: 'Thử câu khác thay cho: thôi mà' }).click()
  await expect(page.getByText('[mock] Nói vậy mà nghe được à?')).toBeHidden()
  await expect(page.getByText('Mình xin lỗi nhé')).toBeHidden()

  await send(page, 'Mình xin lỗi vì trả lời muộn')
  await expect(page.getByText('[mock] Nói tiếp đi...')).toBeVisible({ timeout: REPLY_TIMEOUT })

  await page.getByRole('button', { name: 'So sánh hai nhánh' }).click()
  const sheet = page.getByRole('dialog', { name: 'So sánh hai cách nói' })
  await expect(sheet.getByRole('region', { name: 'Câu cũ' })).toContainText('thôi mà')
  await expect(sheet.getByRole('region', { name: 'Câu mới' })).toContainText('Mình xin lỗi vì trả lời muộn')
  await expect(sheet).toContainText('Câu mới được hơn câu cũ')
})
