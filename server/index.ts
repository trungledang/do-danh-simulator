import { createApp } from './app'
import { createLlmFromEnv } from './llm'
import { createStoreFromEnv } from './store'

try {
  process.loadEnvFile() // đọc .env nếu có (Node >= 21)
} catch {
  /* không có .env -> dùng biến môi trường sẵn có */
}

const port = Number(process.env.PORT ?? 3001)
createApp({ llm: createLlmFromEnv(), store: createStoreFromEnv() }).listen(port, () => {
  console.log(`[api] http://localhost:${port}`)
})
