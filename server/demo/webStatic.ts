import express, { Router } from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'

// F79: chạy công khai bằng MỘT server. Express phát luôn bản build của Vite (dist/) cùng nguồn với /api,
// nên cookie phiên và lời gọi `fetch('/api/...')` của FE giữ nguyên như khi dev qua proxy của Vite.

/** Thư mục build để phát; null = không phát (dev dùng Vite :5173). WEB_DIR ghi đè, production mặc định 'dist'. */
export function resolveWebDir(env: NodeJS.ProcessEnv = process.env): string | null {
  const dir = env.WEB_DIR || (env.NODE_ENV === 'production' ? 'dist' : '')
  if (!dir) return null
  const abs = path.resolve(dir)
  if (!existsSync(path.join(abs, 'index.html'))) {
    console.error(`[web] không thấy ${dir}/index.html -> chỉ chạy API (chạy npm run build trước)`)
    return null
  }
  return abs
}

export function createWebRoutes(webDir: string): Router {
  const router = Router()
  router.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('X-Frame-Options', 'DENY')
    next()
  })
  // File trong assets/ có mã băm trong tên: cache lâu được. index.html luôn hỏi lại để bản deploy mới tới ngay.
  router.use('/assets', express.static(path.join(webDir, 'assets'), { immutable: true, maxAge: '365d', fallthrough: false }))
  router.use(express.static(webDir, { index: false, maxAge: '1h' }))
  // Địa chỉ của từng màn (src/lib/routes.ts) do FE đọc: mọi GET không phải /api trả index.html.
  router.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path === '/api' || req.path.startsWith('/api/')) return next()
    res.set('Cache-Control', 'no-cache')
    res.sendFile(path.join(webDir, 'index.html'))
  })
  return router
}
