import { createApp } from './app'
import { createLlmFromEnv } from './llm'

try {
  process.loadEnvFile() // đọc .env nếu có (Node >= 21)
} catch {
  /* không có .env -> dùng biến môi trường sẵn có */
}

const port = Number(process.env.PORT ?? 3001)
createApp({ llm: createLlmFromEnv() }).listen(port, () => {
  console.log(`[api] http://localhost:${port}`)
})
