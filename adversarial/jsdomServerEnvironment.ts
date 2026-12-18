import { builtinEnvironments, type Environment } from 'vitest/runtime'

// Môi trường `jsdom-server` (đặt tên ở vite.config.ts test.alias): DOM của jsdom cho component React, nhưng biến đổi
// module kiểu server (ssr) để test giao diện gọi được route thật có SQLite. Môi trường jsdom có sẵn biến đổi kiểu
// trình duyệt nên không nạp được node:sqlite. Dòng docblock chỉ nhận tên ([\w-]+), không nhận đường dẫn file.
const jsdomWithServer: Environment = {
  name: 'jsdom-server',
  viteEnvironment: 'ssr',
  setup: (global, options) => builtinEnvironments.jsdom.setup(global, options),
}

export default jsdomWithServer
