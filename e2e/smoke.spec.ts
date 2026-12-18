import { expect, test } from '@playwright/test'

test('trang chủ mở được và API sống', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /dỗ dành simulator/i })).toBeVisible()
  const health = await request.get('/api/health')
  expect(await health.json()).toEqual({ ok: true })
})

test('chọn chơi khách thì lần sau vào thẳng màn chọn kịch bản', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /chơi với tư cách khách/i }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Hoặc tập nhanh với tình huống mẫu' })).toBeVisible()
})
