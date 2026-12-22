import { createGoogleVerifierFromEnv } from './account/googleVerifier'
import { createMailerFromEnv } from './account/mailer'
import { createApp, DEFAULT_AI_LIMITS } from './app'
import { createProviderRouterFromEnv } from './ai/providerRouter'
import { createSiteGuard, readDailyBudget } from './demo/siteGuard'
import { resolveWebDir } from './demo/webStatic'
import { createStoreFromEnv } from './store'

try {
  process.loadEnvFile() // đọc .env nếu có (Node >= 21)
} catch {
  /* không có .env -> dùng biến môi trường sẵn có */
}

const port = Number(process.env.PORT ?? 3001)
// F79: bản dùng thử công khai luôn tắt tài khoản. Lời báo riêng tư hứa "không lưu cuộc tập lên server",
// và ổ đĩa của host miễn phí mất dữ liệu SQLite khi deploy lại.
const isPublicDemo = process.env.PUBLIC_DEMO === 'true'
if (isPublicDemo) console.log('[demo] PUBLIC_DEMO=true -> chỉ chơi khách, không mở SQLite')
const store = isPublicDemo ? null : createStoreFromEnv()
const app = createApp({
  // v3.0 W0: route chưa biết gói nên mọi người đi luồng free; W1 chọn theo EntitlementService.
  llm: createProviderRouterFromEnv().forTier('free').combined,
  store,
  mailer: store && createMailerFromEnv(),
  google: createGoogleVerifierFromEnv(),
  isSecure: process.env.NODE_ENV === 'production',
  aiLimitsPerMinute: {
    user: Number(process.env.AI_LIMIT_USER || DEFAULT_AI_LIMITS.user),
    guestIp: Number(process.env.AI_LIMIT_GUEST_IP || DEFAULT_AI_LIMITS.guestIp),
  },
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  // F79: chạy công khai (xem docs/deploy.md)
  isPublicDemo,
  isIpDebug: process.env.DEBUG_CLIENT_IP === 'true',
  siteGuard: createSiteGuard({ dailyBudget: readDailyBudget(process.env.AI_DAILY_BUDGET) }),
  webDir: resolveWebDir(),
})
app.listen(port, () => {
  console.log(`[api] http://localhost:${port}`)
})
