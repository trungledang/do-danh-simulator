import { createGoogleVerifierFromEnv } from './account/googleVerifier'
import { createMailerFromEnv } from './account/mailer'
import { createApp, DEFAULT_AI_LIMITS } from './app'
import { createLlmFromEnv } from './llm'
import { createStoreFromEnv } from './store'

try {
  process.loadEnvFile() // đọc .env nếu có (Node >= 21)
} catch {
  /* không có .env -> dùng biến môi trường sẵn có */
}

const port = Number(process.env.PORT ?? 3001)
const store = createStoreFromEnv()
const app = createApp({
  llm: createLlmFromEnv(),
  store,
  mailer: store && createMailerFromEnv(),
  google: createGoogleVerifierFromEnv(),
  isSecure: process.env.NODE_ENV === 'production',
  aiLimitsPerMinute: {
    user: Number(process.env.AI_LIMIT_USER || DEFAULT_AI_LIMITS.user),
    guestIp: Number(process.env.AI_LIMIT_GUEST_IP || DEFAULT_AI_LIMITS.guestIp),
  },
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
})
app.listen(port, () => {
  console.log(`[api] http://localhost:${port}`)
})
