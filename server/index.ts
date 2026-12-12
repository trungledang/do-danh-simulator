import { createMailerFromEnv } from './account/mailer'
import { createApp } from './app'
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
  isSecure: process.env.NODE_ENV === 'production',
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
})
app.listen(port, () => {
  console.log(`[api] http://localhost:${port}`)
})
