import { expect, test, type Page } from '@playwright/test'
import { PLAYBOOK } from '../shared/playbook'
import { signUp } from './helpers'

// v3.0 W4 phần B (phòng phân tích tâm lý), chạy với LLM_MODE=mock (playwright.config.ts).
// Mock phòng tập: tin có "xin lỗi" là lời xin lỗi trọn vẹn ('[mock] Thôi được.', '[mock] Nói tiếp đi...'),
// câu khác là coi nhẹ ('[mock] Nói vậy mà nghe được à?'). Mock /api/rehearsal/autopsy: một mục cho mỗi tin của
// người chơi, `why` bắt đầu "[mock]", câu chưa tốt có `rewrite` bắt đầu "[mock] Viết lại:" (đánh giá do code tính
// từ delta: câu xin lỗi thường 'good', câu coi nhẹ 'bad'), `keyLesson` là "[mock] Bài học chính".

const REPLY_TIMEOUT = 15_000 // nhịp gõ tự nhiên: mỗi bong bóng tới 2,5 giây, cộng thời gian server
const firstCard = PLAYBOOK[0]

async function openAsGuest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi với tư cách khách/i }).click()
  await expect(page.getByRole('heading', { name: 'Hoặc tập nhanh với tình huống mẫu' })).toBeVisible()
}

async function tryFirstCard(page: Page) {
  await page.getByRole('button', { name: /thẻ chiêu 30 giây/i }).click()
  const sheet = page.getByRole('dialog', { name: 'Thẻ chiêu 30 giây' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: `Thử áp dụng: ${firstCard.vi.title}` }).click()
  await expect(page).toHaveURL(/\/practice\/session$/)
}

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: /tin nhắn/i }).fill(text)
  await page.getByRole('button', { name: /^gửi$/i }).click()
}

test('thẻ chiêu: mở từ màn chọn, "Thử áp dụng" vào phòng tập với mẹo của thẻ trên ô nhập', async ({ page }) => {
  await openAsGuest(page)
  await tryFirstCard(page)
  const tip = page.getByRole('complementary', { name: 'Chiêu đang tập' })
  await expect(tip).toBeVisible()
  await expect(tip).toContainText(firstCard.vi.good)
  await expect(page.getByRole('textbox', { name: /tin nhắn/i })).toBeEnabled()
  await tip.getByRole('button', { name: 'Ẩn chiêu đang tập' }).click()
  await expect(tip).toBeHidden()
})

test('khách nhắn 2 lượt rồi mở phân tích từ công cụ: 2 mục, có bài học chính, câu coi nhẹ có câu viết lại', async ({ page }) => {
  await openAsGuest(page)
  await tryFirstCard(page)

  await send(page, 'thôi mà')
  await expect(page.getByText('[mock] Nói vậy mà nghe được à?').first()).toBeVisible({ timeout: REPLY_TIMEOUT })
  await send(page, 'Anh xin lỗi em, anh quên kỷ niệm của mình')
  await expect(page.getByText('[mock] Nói tiếp đi...').first()).toBeVisible({ timeout: REPLY_TIMEOUT })

  await page.getByRole('button', { name: 'Công cụ tập' }).click()
  await page.getByRole('dialog', { name: 'Công cụ tập' }).getByRole('button', { name: /Phân tích từng câu/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Phân tích sau trận' })
  await expect(sheet.getByText('[mock] Bài học chính')).toBeVisible({ timeout: REPLY_TIMEOUT })
  const items = sheet.getByRole('list', { name: 'Phân tích sau trận' }).getByRole('article')
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText('thôi mà')
  await expect(items.first()).toContainText('[mock] Viết lại:')
  await expect(items.nth(1)).toContainText('xin lỗi')
  // khách: chép được nhưng không có nút lưu vào sổ tay
  await expect(sheet.getByRole('button', { name: /Lưu vào sổ tay/ })).toHaveCount(0)
})

test('sổ tay: người đã đăng nhập tạo ghi chú, thấy trong danh sách, rồi xoá', async ({ page }) => {
  test.slow() // băm mật khẩu cố ý chậm
  await signUp(page)
  await page.getByRole('button', { name: /sổ tay của bạn/i }).click()
  await expect(page).toHaveURL(/\/notebook$/)
  await expect(page.getByText(/Sổ tay còn trống/)).toBeVisible()

  await page.getByRole('button', { name: '+ Ghi chú mới' }).click()
  const sheet = page.getByRole('dialog', { name: 'Ghi chú mới' })
  await sheet.getByLabel('Tiêu đề').fill('Nhận lỗi trước')
  await sheet.getByLabel('Nội dung').fill('Nói rõ mình sai ở đâu rồi mới giải thích.')
  await sheet.getByLabel('Nhãn').fill('lewicki, mẹ')
  await sheet.getByRole('button', { name: 'Lưu ghi chú' }).click()
  await expect(sheet).toBeHidden()

  const note = page.getByRole('article', { name: 'Nhận lỗi trước' })
  await expect(note).toContainText('Nói rõ mình sai ở đâu rồi mới giải thích.')
  await expect(note).toContainText('#lewicki')

  await page.reload() // lưu thật trên server, không chỉ trên màn
  await expect(page.getByRole('article', { name: 'Nhận lỗi trước' })).toBeVisible()

  await page.getByRole('button', { name: 'Xoá ghi chú: Nhận lỗi trước' }).click()
  await page.getByRole('dialog', { name: 'Xoá ghi chú này?' }).getByRole('button', { name: 'Xoá ghi chú' }).click()
  await expect(page.getByRole('article', { name: 'Nhận lỗi trước' })).toBeHidden()
  await expect(page.getByText(/Sổ tay còn trống/)).toBeVisible()
})
