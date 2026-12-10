import { expect, test } from '@playwright/test'

test('trang chủ mở được và API sống', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /dỗ dành simulator/i })).toBeVisible()
  const health = await request.get('/api/health')
  expect(await health.json()).toEqual({ ok: true })
})

// TODO(B4): e2e/game.spec.ts — chọn kịch bản -> gửi "xin lỗi" x4 -> thấy màn THẮNG
