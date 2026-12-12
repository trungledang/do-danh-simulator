import { defineConfig, devices } from '@playwright/test'

// Cổng riêng, khác `npm run dev` (5173/3001): mở dev với AI thật vẫn chạy e2e được, không dùng nhầm server.
const WEB_PORT = '5183'
const API_PORT = '3101'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: `http://localhost:${WEB_PORT}`, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev:e2e',
    url: `http://localhost:${WEB_PORT}`,
    reuseExistingServer: false,
    env: { LLM_MODE: 'mock', DB_PATH: ':memory:', WEB_PORT, PORT: API_PORT, AI_LIMIT_GUEST_IP: '1000' }, // e2e luôn dùng mock LLM: tất định, không tốn quota
  },
})
