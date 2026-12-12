/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // e2e (WEB_PORT) chạy song song với dev được: cổng riêng và cache riêng
  cacheDir: process.env.WEB_PORT ? 'node_modules/.vite-e2e' : undefined,
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: Boolean(process.env.WEB_PORT),
    headers: { 'Referrer-Policy': 'no-referrer-when-downgrade' }, // nút Google cần khi chạy ở http://localhost
    proxy: { '/api': `http://localhost:${process.env.PORT ?? 3001}` },
  },
  test: {
    environment: 'node',
    testTimeout: 20_000, // băm mật khẩu cố tình chậm (~0,5s/lần); không giảm độ khó chỉ để test nhanh
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts', 'shared/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
  },
})
