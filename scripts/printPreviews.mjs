// In các ảnh JPEG nhỏ của e2e/screenshots.spec.ts ra log CI dưới dạng base64, mỗi ảnh nằm giữa hai dòng mốc.
// Dùng khi người soát chỉ đọc được log CI chứ không tải được artifact. Ảnh gốc PNG vẫn ở artifact "screenshots".
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? 'test-results/previews'
let files = []
try {
  files = readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort()
} catch {
  console.log(`Không có thư mục ${dir}: e2e chưa chụp ảnh xem trước.`)
  process.exit(0)
}
for (const f of files) {
  console.log(`=====PREVIEW-BEGIN ${f}`)
  const b64 = readFileSync(join(dir, f)).toString('base64')
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000))
  console.log(`=====PREVIEW-END ${f}`)
}
console.log(`Đã in ${files.length} ảnh xem trước.`)
