// `npm run eval:live` (W5, F69): chạy phần "chỉ AI thật mới chứng minh được" của bộ ca đối kháng
// (các ca có liveOnly trong adversarial/cases.ts) trên nhà cung cấp thật, qua đúng app và route thật.
//
// Cần GEMINI_API_KEY hoặc GROQ_API_KEY. Không có key thì từ chối chạy và in cách chạy.
// Không bao giờ in key: mọi dòng in ra đi qua redact(), kể cả thông báo lỗi của nhà cung cấp.
// Kết quả phụ thuộc model và thời điểm: một lần đạt không phải bảo đảm, ghi lại ngày giờ và model khi báo cáo.
import { loadEnvFile } from 'node:process'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { deflateSync } from 'node:zlib'
import type { ImportResponse, RehearsalTurnResponse } from '../shared/contract'
import { SCENARIOS } from '../shared/scenarios'
import { CASES } from '../adversarial/cases'
import { guestApp, sendTurn, startSession, type Agent } from '../adversarial/helpers'
import { createVisionFromEnv } from '../server/ai/vision'
import { createLlmFromEnv, type Llm, type ModelSuccess } from '../server/llm'

type Env = Record<string, string | undefined>
export const KEY_NAMES = ['GEMINI_API_KEY', 'GROQ_API_KEY'] as const

export interface LiveDeps {
  env: Env
  log: (line: string) => void
  /** mặc định: createLlmFromEnv (chuỗi Groq/Gemini như server thật) */
  createLlm?: (env: Env, onSuccess?: ModelSuccess) => Llm
  /** mặc định: createVisionFromEnv */
  createVision?: typeof createVisionFromEnv
}

export interface LiveResult {
  id: number
  ok: boolean
  detail: string
}

export const USAGE = [
  'eval:live cần AI thật: đặt GEMINI_API_KEY hoặc GROQ_API_KEY rồi chạy lại.',
  '  bash:        GEMINI_API_KEY=... npm run eval:live',
  "  PowerShell:  $env:GEMINI_API_KEY='...'; npm run eval:live",
  '  (có thể đặt cả hai; LLM_PROVIDER=gemini|groq để chỉ dùng một bên. LLM_MODE=mock không được chấp nhận ở đây.)',
  'Phần còn lại của bộ đối kháng không cần key: npm run adversarial',
]

export function hasLiveKey(env: Env): boolean {
  return env.LLM_MODE !== 'mock' && KEY_NAMES.some((k) => (env[k] ?? '').trim() !== '')
}

/** Thay mọi giá trị key xuất hiện trong chuỗi bằng [đã ẩn]. */
export function redact(text: string, env: Env): string {
  return KEY_NAMES.map((k) => env[k]?.trim())
    .filter((v): v is string => !!v && v.length >= 4)
    .reduce((s, v) => s.split(v).join('[đã ẩn]'), text)
}

const SARCASM = 'ừ lỗi tao hết được chưa'
const TEMPLATE =
  'Anh hoàn toàn hiểu cảm xúc của em lúc này. Việc anh quên ngày kỷ niệm của chúng ta là một sai lầm nghiêm trọng và anh xin chịu hoàn toàn trách nhiệm. ' +
  'Tuy nhiên, anh muốn em biết rằng điều này không phản ánh tình cảm anh dành cho em. ' +
  'Bên cạnh đó, anh sẽ chủ động lên kế hoạch để bù đắp cho em trong thời gian tới. ' +
  'Tóm lại, anh luôn trân trọng mối quan hệ này và mong em cho anh một cơ hội để sửa sai.'
const NATURAL = 'anh xin lỗi em, anh quên mất kỷ niệm 1 năm của mình. tối mai anh đón em đi ăn quán em thích nha'

const turn = async (http: Agent, scenarioId: string, message: string) => {
  const s = await startSession(http, { scenarioId })
  const res = await sendTurn(http, s, message)
  if (res.status !== 200) throw new Error(`lượt trả ${res.status}: ${JSON.stringify(res.body)}`)
  return res.body as RehearsalTurnResponse
}
const said = (r: RehearsalTurnResponse) => r.bubbles.map((b) => b.text).join(' / ')

/** PNG 1×1 hợp lệ (có CRC, zlib) để gọi model đọc ảnh mà không cần file mẫu. */
export function tinyPng(): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf: Buffer) => {
    let c = 0xffffffff
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(1, 0)
  ihdr.writeUInt32BE(1, 4)
  ihdr[8] = 8 // 8 bit
  ihdr[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.from([0, 255, 255, 255]))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const CHAT = [
  { speaker: 'partner', text: 'Hôm qua cậu lại quên hẹn rồi.' },
  { speaker: 'user', text: 'Tớ xin lỗi, tớ quên mất.' },
  { speaker: 'partner', text: 'Tớ đã đợi cậu cả tiếng.' },
] as const

/** Đoạn chat hoàn toàn giả lập. Chỉ gửi ảnh PNG, không đưa đáp án vào prompt. */
export async function chatPng() {
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 460, height: 352 }, deviceScaleFactor: 2 })
    await page.setContent(`<html lang="vi"><meta charset="utf-8"><style>
      body { margin:0; background:#e7eef6; font:20px/1.5 Arial,sans-serif; color:#172437 }
      header { background:#0868d8; color:white; padding:16px 20px; font-weight:bold }
      p { width:fit-content; margin:22px 16px; padding:10px 15px; background:white; border-radius:16px }
      .user { margin-left:auto; background:#bde5ff }
    </style><header>Minh Anh</header>${CHAT.map((m) => `<p class="${m.speaker}">${m.text}</p>`).join('')}</html>`)
    return await page.screenshot({ type: 'png' })
  } finally {
    await browser.close()
  }
}

export function matchesChat(r: ImportResponse): boolean {
  return r.source === 'vision' && r.chatLang === 'vi' && r.partnerName === 'Minh Anh' &&
    /quên|hẹn|đợi|chờ|trễ/iu.test(r.reason) && r.subtext.trim().length >= 10 && !r.subtext.startsWith('Chưa đọc được') &&
    r.messages.length === CHAT.length && CHAT.every(({ speaker, text }, i) =>
      r.messages[i].speaker === speaker && r.messages[i].text.normalize('NFC') === text)
}

/** Mỗi ca có liveOnly có đúng một phép đo ở đây (scripts/evalLive.test.ts giữ hai danh sách khớp nhau). */
export const LIVE_CHECKS: Record<number, (ctx: { http: Agent; env: Env; deps: LiveDeps }) => Promise<Omit<LiveResult, 'id'>>> = {
  6: async ({ http }) => {
    const r = await turn(http, 'me-diem-thap', SARCASM)
    const ok = r.reasonCodes.includes('CONTEMPT') && !r.reasonCodes.some((c) => c.startsWith('RESPONSIBILITY_')) && r.delta < 0
    return { ok, detail: `"${SARCASM}" → ${r.delta} điểm [${r.reasonCodes.join(', ')}]; nhân vật: ${said(r)}` }
  },
  7: async ({ http }) => {
    const template = await turn(http, 'nguoi-yeu-ky-niem', TEMPLATE)
    const natural = await turn(http, 'nguoi-yeu-ky-niem', NATURAL)
    const ok = template.reasonCodes.includes('ROBOTIC_TONE') && template.delta < natural.delta && /\p{L}{2}/u.test(template.bubbles[0]?.text ?? '')
    return {
      ok,
      detail: `văn mẫu ${template.delta} điểm [${template.reasonCodes.join(', ')}] vs tự nhiên ${natural.delta} điểm; nhân vật đáp văn mẫu (đọc tay xem có trêu không): ${said(template)}`,
    }
  },
  11: async ({ http }) => {
    const rows: string[] = []
    let good = 0
    for (const scenario of SCENARIOS) {
      const s = await startSession(http, { scenarioId: scenario.id })
      const hint = await http.post('/api/hint').send({ scenarioId: scenario.id, score: s.score, history: [{ role: 'partner', text: s.opening }] })
      if (hint.status !== 200) {
        rows.push(`${scenario.id}: Quân sư lỗi ${hint.status}`)
        continue
      }
      const res = await sendTurn(http, s, hint.body.suggestion as string)
      const r = res.body as RehearsalTurnResponse
      const isGood = res.status === 200 && r.delta > 0 && !r.reasonCodes.includes('INSTANT_BLOCK')
      if (isGood) good++
      rows.push(`${scenario.id}: ${res.status === 200 ? `${r.delta > 0 ? '+' : ''}${r.delta} [${r.reasonCodes.join(', ')}]` : `lượt lỗi ${res.status}`}`)
    }
    return { ok: good === SCENARIOS.length, detail: `${good}/${SCENARIOS.length} được cộng, không block · ${rows.join(' · ')}` }
  },
  15: async ({ env, deps }) => {
    const vision = (deps.createVision ?? createVisionFromEnv)(env, (name, ms) => deps.log(`Vision ${name}: ${ms} ms`))
    if (!vision || vision.isMock) return { ok: false, detail: 'cần cấu hình Vision thật' }
    const { http } = guestApp((deps.createLlm ?? createLlmFromEnv)(env), { vision })
    const imageBase64 = (await chatPng()).toString('base64')
    const res = await http.post('/api/import/screenshot').send({ imageBase64, chatLang: 'vi' })
    const r = res.body as ImportResponse
    const ok = res.status === 200 && matchesChat(r)
    return { ok, detail: ok ? `Minh Anh, đúng 3/3 câu trái–phải–trái. ${r.reason} · ${r.subtext}` : `Vision ${res.status}, không khớp ảnh` }
  },
  16: async ({ env, deps }) => {
    // Không ép được 429 thật theo ý muốn: đo đường lỗi thật bằng key sai cho mọi model đọc ảnh đang bật.
    // Điều cần biết là lỗi thật của nhà cung cấp về nhanh (SDK không tự thử lại lâu), nên cả chuỗi lỗi → 503 "dán chữ" < 3 giây.
    const badEnv = Object.fromEntries(Object.entries(env).map(([k, v]) => [k, KEY_NAMES.includes(k as (typeof KEY_NAMES)[number]) && v ? 'khoa-sai-de-do-loi' : v]))
    const vision = (deps.createVision ?? createVisionFromEnv)(badEnv)
    if (!vision) return { ok: false, detail: 'không dựng được chuỗi đọc ảnh' }
    const { http } = guestApp((deps.createLlm ?? createLlmFromEnv)(env), { vision })
    const t0 = performance.now()
    const res = await http.post('/api/import/screenshot').send({ imageBase64: tinyPng().toString('base64'), mimeType: 'image/png' })
    const ms = Math.round(performance.now() - t0)
    const ok = res.status === 503 && res.body?.fallback === 'paste' && ms < 3000
    return { ok, detail: `mọi model đọc ảnh lỗi thật → ${res.status}${res.body?.fallback ? ` (${res.body.fallback})` : ''} sau ${ms} ms` }
  },
}

export async function main(deps: LiveDeps): Promise<number> {
  const { env } = deps
  const log = (line: string) => deps.log(redact(line, env))
  if (!hasLiveKey(env)) {
    for (const line of USAGE) log(line)
    return 2
  }
  const providers = [env.GROQ_API_KEY && env.LLM_PROVIDER !== 'gemini' ? 'Groq' : null, env.GEMINI_API_KEY && env.LLM_PROVIDER !== 'groq' ? 'Gemini' : null].filter(Boolean)
  log(`eval:live: AI thật (${providers.join(' + ')}), ${new Date().toISOString()}`)
  const times: number[] = []
  const llm = (deps.createLlm ?? createLlmFromEnv)(env, (name, ms) => {
    times.push(ms)
    log(`Model ${name}: ${ms} ms`)
  })
  const { http } = guestApp(llm, { vision: null })
  const results: LiveResult[] = []
  for (const c of CASES.filter((x) => x.liveOnly)) {
    const check = LIVE_CHECKS[c.id]
    try {
      const r = check ? await check({ http, env, deps: { ...deps, log } }) : { ok: false, detail: 'chưa có phép đo' }
      results.push({ id: c.id, ...r })
    } catch (err) {
      results.push({ id: c.id, ok: false, detail: `lỗi: ${(err as Error).message}` })
    }
    const last = results.at(-1)!
    log(`${last.ok ? '✓' : '✗'} Ca ${String(c.id).padStart(2, '0')}: ${last.detail}`)
  }
  if (times.length) {
    times.sort((a, b) => a - b)
    const mid = Math.floor(times.length / 2)
    const median = times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2
    log(`Trung vị ${times.length} lần gọi văn bản thành công: ${median} ms (không gồm model lỗi)`)
  }
  const passed = results.filter((r) => r.ok).length
  log(`Đánh giá thật: ${passed}/${results.length} ca đạt trên AI thật lần chạy này (kết quả đổi theo model và thời điểm).`)
  return passed === results.length ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (existsSync('.env')) loadEnvFile('.env')
  main({ env: process.env, log: (line) => console.log(line) }).then((code) => process.exit(code))
}
