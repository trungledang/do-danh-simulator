import { expect, test, type Page } from '@playwright/test'

// v3.0 W4 (F67): ngôn ngữ giao diện. Đổi sang English trong cài đặt thì nút, menu, cài đặt và lối vào phòng tập đổi
// sang tiếng Anh ngay; kịch bản và lời nhân vật vẫn theo ngôn ngữ của kịch bản. Tải lại vẫn giữ, đổi về được.

async function openAsGuest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi với tư cách khách/i }).click()
  await expect(page.getByRole('heading', { name: 'Hoặc tập nhanh với tình huống mẫu' })).toBeVisible()
}

test('đổi giao diện sang English: màn chọn kịch bản, phòng tập và cài đặt là tiếng Anh, tải lại vẫn giữ, đổi về được', async ({ page }) => {
  await openAsGuest(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')

  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.getByRole('dialog', { name: 'Cài đặt' }).getByText('English', { exact: true }).click()

  // Cài đặt đổi ngay, cả tên hộp
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await expect(settings.getByText('Display language')).toBeVisible()
  await expect(settings.getByText('Light / dark')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await expect(settings).toBeHidden()

  // Màn chọn kịch bản và lối vào phòng tập
  await expect(page.getByRole('heading', { name: 'Or try a sample scenario' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Practice with real people' })).toBeVisible()
  await expect(page.getByRole('button', { name: /start with one line/i })).toBeVisible()

  // Tải lại vẫn giữ (khách lưu trên máy)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { name: 'Or try a sample scenario' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Practice with real people' })).toBeVisible()

  // Đổi về tiếng Việt: tên ngôn ngữ luôn viết bằng chính nó nên vẫn tìm được
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByText('Tiếng Việt', { exact: true }).click()
  const caiDat = page.getByRole('dialog', { name: 'Cài đặt' })
  await expect(caiDat).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await caiDat.getByRole('button', { name: 'Đóng cài đặt' }).click()
  await expect(page.getByRole('heading', { name: 'Hoặc tập nhanh với tình huống mẫu' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tập với người thật' })).toBeVisible()
})
