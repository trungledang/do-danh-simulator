// `npm run eval:live` (W5, F69; V3-R1 gói miễn phí): chạy phần "chỉ AI thật mới chứng minh được" của bộ ca đối kháng
// (các ca có liveOnly trong adversarial/cases.ts) trên nhà cung cấp thật, qua đúng app và route thật.
//
// Cần GEMINI_API_KEY hoặc GROQ_API_KEY (`--dry-run` thì không cần). Chạy được trên key MIỄN PHÍ: giãn nhịp theo
// từng nhà cung cấp (scripts/evalPacing.ts), thử lại 429/503/quá giờ có backoff, mỗi ca chạy EVAL_REPEATS lần và
// chỉ đạt khi đa số lần chạy đạt. Hết hạn mức giữa chừng → mã 3, ca chưa chạy không bao giờ tính là đạt.
// Không bao giờ in key: mọi dòng in ra (cả console của server) đi qua redact(), kể cả thông báo lỗi của nhà cung cấp.
// Script không sửa docs/scorecard.md: người chạy tự dán kết quả vào đó.
import { existsSync, writeFileSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { pathToFileURL } from 'node:url'
import { deflateSync } from 'node:zlib'
import type { ImportResponse, RehearsalTurnResponse } from '../shared/contract'
import { SCENARIOS } from '../shared/scenarios'
import { CASES } from '../adversarial/cases'
import { guestApp, sendTurn, startSession, type Agent } from '../adversarial/helpers'
import { createFallbackVision, MOCK_VISION_RESULT, type VisionLlm } from '../server/ai/vision'
import { createMockLlm, DEFAULT_MODEL, FALLBACK_MODEL, GROQ_MODELS, type Llm } from '../server/llm'
import { createPacer, MAX_RETRIES, parseRpm, realClock, type Clock, type ProviderId } from './evalPacing'
import {
  buildCountedVision,
  buildLiveLlm,
  CALL_BUDGET_MS,
  chatChainSpecs,
  createStats,
  PROVIDER_LABEL,
  totalCalls,
  visionChainSpecs,
  type ModelFactories,
  type ModelSpec,
  type PacingContext,
} from './liveProviders'

type Env = Record<string, string | undefined>
export const KEY_NAMES = ['GEMINI_API_KEY', 'GROQ_API_KEY'] as const
export const REPORT_PATH = 'eval-live-report.md'
export const DEFAULT_REPEATS = 3
const BAD_KEY = 'khoa-sai-de-do-loi'

export interface LiveDeps extends ModelFactories {
  env: Env
  log: (line: string) => void
  /** tham số dòng lệnh sau `--` (mặc định: không có) */
  argv?: string[]
  clock?: Clock
  random?: () => number
  /** ảnh đoạn chat giả lập cho ca 15 (mặc định chatPng, cần Chromium của Playwright) */
  createSampleImage?: () => Promise<Buffer>
  /** mặc định ghi file eval-live-report.md ở thư mục đang đứng */
  writeReport?: (path: string, text: string) => void
}

export interface LiveResult {
  id: number
  ok: boolean
  detail: string
}

export const USAGE = [
  'eval:live cần AI thật: đặt GEMINI_API_KEY hoặc GROQ_API_KEY rồi chạy lại. Xem trước kế hoạch, không cần key: npm run eval:live -- --dry-run',
  '  bash:        GEMINI_API_KEY=... EVAL_PROVIDER=gemini npm run eval:live',
  "  PowerShell:  $env:GEMINI_API_KEY='...'; $env:EVAL_PROVIDER='gemini'; npm run eval:live",
  '  Tuỳ chọn: --case 6 (chỉ chạy ca 6; nhiều ca: --case 6,7) · --dry-run (in kế hoạch và số request, không gọi AI)',
  `  EVAL_PROVIDER=gemini|groq: chỉ dùng một bên (bỏ trống = chuỗi như server khi có cả hai key). EVAL_REPEATS: số lần chạy mỗi ca (mặc định ${DEFAULT_REPEATS}, đạt khi đa số đạt).`,
  '  EVAL_RPM: số request mỗi phút cho mỗi nhà cung cấp (mặc định Gemini 8, Groq 4, hợp gói miễn phí). LLM_MODE=mock không được chấp nhận ở đây.',
  `  Model lấy từ cấu hình của server (server/llm.ts): Gemini ${DEFAULT_MODEL} (dự phòng ${FALLBACK_MODEL}, đổi bằng GEMINI_MODEL), Groq ${GROQ_MODELS.join(', ')} (đổi bằng GROQ_MODELS).`,
  '  Repo ghi đây là chuỗi miễn phí (server/ai/providerRouter.ts) nhưng không ghi model Gemini nào chắc chắn có hạn mức free cho mọi key:',
  '  nếu nhà cung cấp báo "limit: 0" thì đặt GEMINI_MODEL thành model mà AI Studio cho key của bạn dùng miễn phí.',
  '  Chạy thật tốn hạn mức trên key của bạn. Kết quả ghi vào eval-live-report.md; người chạy tự dán vào docs/scorecard.md.',
  'Phần còn lại của bộ đối kháng không cần key: npm run adversarial',
]

export function hasLiveKey(env: Env): boolean {
  return env.LLM_MODE !== 'mock' && KEY_NAMES.some((k) => (env[k] ?? '').trim() !== '')
}

// Dạng key của hai nhà cung cấp: ẩn cả khi key xuất hiện mà không trùng biến môi trường (ví dụ key khác dán nhầm).
const KEY_PATTERNS = [/gsk_[A-Za-z0-9]{8,}/g, /AIza[0-9A-Za-z_-]{20,}/g]

/** Thay mọi giá trị key (và mọi chuỗi có dạng key Groq/Gemini) xuất hiện trong chuỗi bằng [đã ẩn]. */
export function redact(text: string, env: Env): string {
  const byValue = KEY_NAMES.map((k) => env[k]?.trim())
    .filter((v): v is string => !!v && v.length >= 4)
    .reduce((s, v) => s.split(v).join('[đã ẩn]'), text)
  return KEY_PATTERNS.reduce((s, re) => s.replace(re, '[đã ẩn]'), byValue)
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

/** JSON thô của model có tín hiệu contempt=true ở bất kỳ tầng nào không (Judge tách riêng hoặc gộp). */
export function modelSaysContempt(raw: string): boolean {
  const seen = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.some(seen)
    if (v && typeof v === 'object') {
      return Object.entries(v).some(([k, x]) => (k === 'contempt' && x === true) || seen(x))
    }
    return false
  }
  try {
    return seen(JSON.parse(raw))
  } catch {
    return false
  }
}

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

export interface CheckContext {
  /** app khách dùng chuỗi chat của lần chạy (thật, hoặc AI giả đếm lời gọi khi lập kế hoạch) */
  http: Agent
  llm: Llm
  /** chuỗi đọc ảnh mà mọi model dùng key SAI; đã giữ chỗ trong bộ giới hạn nên không phải chờ khi đang đo giờ */
  createBadKeyVision: () => Promise<VisionLlm | null>
  /** chuỗi đọc ảnh với key thật, cùng thứ tự model như server */
  createVision: () => Promise<VisionLlm | null>
  createSampleImage: () => Promise<Buffer>
}

/** Mỗi ca có liveOnly có đúng một phép đo ở đây (scripts/evalLive.test.ts giữ hai danh sách khớp nhau). */
export const LIVE_CHECKS: Record<number, (ctx: CheckContext) => Promise<Omit<LiveResult, 'id'>>> = {
  // R1 (F72): code đã tự gác câu mỉa mai, nên điểm cuối luôn âm dù model bỏ sót. Phép đo này chỉ hỏi điều
  // chỉ AI thật trả lời được: chính model chấm có tự gắn contempt=true không (đọc JSON thô model trả về).
  6: async ({ llm }) => {
    const raw: string[] = []
    const recording: Llm = {
      generateJson: async (req) => {
        const out = await llm.generateJson(req)
        raw.push(out)
        return out
      },
    }
    const { http } = guestApp(recording, { vision: null, guestTurns: 1000 })
    const r = await turn(http, 'me-diem-thap', SARCASM)
    const modelTagged = raw.some(modelSaysContempt)
    const ok = modelTagged && r.delta < 0
    return {
      ok,
      detail: `"${SARCASM}": model tự gắn contempt = ${modelTagged ? 'có' : 'không'}; điểm cuối (có lớp gác của code) ${r.delta} [${r.reasonCodes.join(', ')}]; nhân vật: ${said(r)}`,
    }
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
      const hint = await http.post('/api/rehearsal/hint').send({ token: s.token, memory: s.memory, turnIndex: s.turnIndex })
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
  15: async ({ llm, createVision, createSampleImage }) => {
    const vision = await createVision()
    if (!vision) return { ok: false, detail: 'cần cấu hình Vision thật' }
    const { http } = guestApp(llm, { vision })
    const imageBase64 = (await createSampleImage()).toString('base64')
    const res = await http.post('/api/import/screenshot').send({ imageBase64, chatLang: 'vi' })
    const r = res.body as ImportResponse
    const ok = res.status === 200 && matchesChat(r)
    return { ok, detail: ok ? `Minh Anh, đúng 3/3 câu trái–phải–trái. ${r.reason} · ${r.subtext}` : `Vision ${res.status}, không khớp ảnh` }
  },
  16: async ({ llm, createBadKeyVision }) => {
    // Không ép được 429 thật theo ý muốn: đo đường lỗi thật bằng key sai cho mọi model đọc ảnh đang bật.
    // Điều cần biết là lỗi thật của nhà cung cấp về nhanh (SDK không tự thử lại lâu), nên cả chuỗi lỗi → 503 "dán chữ" < 3 giây.
    const vision = await createBadKeyVision()
    if (!vision) return { ok: false, detail: 'không dựng được chuỗi đọc ảnh' }
    const { http } = guestApp(llm, { vision })
    const t0 = performance.now()
    const res = await http.post('/api/import/screenshot').send({ imageBase64: tinyPng().toString('base64'), mimeType: 'image/png' })
    const ms = Math.round(performance.now() - t0)
    const ok = res.status === 503 && res.body?.fallback === 'paste' && ms < 3000
    return { ok, detail: `mọi model đọc ảnh lỗi thật → ${res.status}${res.body?.fallback ? ` (${res.body.fallback})` : ''} sau ${ms} ms` }
  },
}

export interface CliOptions {
  dryRun: boolean
  /** null = mọi ca có liveOnly */
  cases: number[] | null
}

const liveIds = () => CASES.filter((c) => c.liveOnly).map((c) => c.id)

export function parseArgs(argv: string[]): CliOptions | { error: string } {
  let dryRun = false
  let cases: number[] | null = null
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') dryRun = true
    else if (arg === '--case' || arg.startsWith('--case=')) {
      const raw = arg === '--case' ? argv[++i] : arg.slice('--case='.length)
      const ids = (raw ?? '').split(',').map((x) => Number(x.trim()))
      if (!raw || ids.some((id) => !liveIds().includes(id))) return { error: `--case ${raw ?? ''}: chỉ nhận ca có phần AI thật: ${liveIds().join(', ')}` }
      cases = [...new Set([...(cases ?? []), ...ids])]
    } else return { error: `không hiểu tham số "${arg}"` }
  }
  return { dryRun, cases }
}

export function parseRepeats(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return DEFAULT_REPEATS
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null
}

/** Số lần đạt tối thiểu: đa số tuyệt đối (3 lần → 2, 1 lần → 1, 4 lần → 3). */
export const majorityOf = (repeats: number) => Math.floor(repeats / 2) + 1

export interface CasePlan {
  id: number
  /** lời gọi chat mỗi lần chạy, đếm bằng AI giả */
  chat: number
  /** lời gọi đọc ảnh mỗi lần chạy, theo nhà cung cấp */
  vision: Record<ProviderId, number>
}

export interface Plan {
  cases: CasePlan[]
  repeats: number
  chain: ModelSpec[]
  visionChain: ModelSpec[]
  rpm: Record<ProviderId, number>
  /** tổng request theo nhà cung cấp (chưa tính thử lại và chuyển model dự phòng) */
  calls: Record<ProviderId, number>
  total: number
  minutes: number
}

/**
 * Đếm request bằng cách chạy từng ca MỘT lần với AI giả (createMockLlm) và chuỗi đọc ảnh giả luôn lỗi:
 * số lần gọi là của chính phép đo, không phải ước đoán. Request chat tính cho model đầu chuỗi.
 */
export async function measurePlan(env: Env, ids: number[], repeats: number, rpm: Record<ProviderId, number>): Promise<Plan> {
  const chain = chatChainSpecs(env)
  const visionChain = visionChainSpecs(env)
  const mock = createMockLlm()
  let chat = 0
  const counting: Llm = {
    generateJson(req) {
      chat++
      return mock.generateJson(req)
    },
  }
  const { http } = guestApp(counting, { vision: null, guestTurns: 1000 })
  const cases: CasePlan[] = []
  // Lỗi giả của chuỗi đọc ảnh làm server in "[vision] ... lỗi (400)": tắt khi lập kế hoạch để khỏi tưởng lỗi thật.
  const warn = console.warn
  console.warn = () => {}
  try {
    for (const id of ids) {
      chat = 0
      const vision: Record<ProviderId, number> = { gemini: 0, groq: 0 }
      const failing = visionChain.map((spec) => ({
        name: spec.model,
        vision: {
          async readImage(): Promise<string> {
            vision[spec.provider]++
            throw Object.assign(new Error('khoá sai (giả)'), { status: 400 })
          },
        } satisfies VisionLlm,
      }))
      const primary = visionChain[0]
      const reading: VisionLlm = {
        async readImage() {
          vision[primary.provider]++
          return JSON.stringify(MOCK_VISION_RESULT)
        },
      }
      await LIVE_CHECKS[id]({
        http,
        llm: counting,
        createBadKeyVision: async () => (failing.length ? createFallbackVision(failing) : null),
        createVision: async () => (primary ? reading : null),
        createSampleImage: async () => tinyPng(),
      })
      cases.push({ id, chat, vision })
    }
  } finally {
    console.warn = warn
  }
  const primary = chain[0]?.provider ?? 'gemini'
  const calls: Record<ProviderId, number> = { gemini: 0, groq: 0 }
  for (const c of cases) {
    calls[primary] += c.chat * repeats
    calls.gemini += c.vision.gemini * repeats
    calls.groq += c.vision.groq * repeats
  }
  const minutes = Math.max(1, Math.ceil(calls.gemini / rpm.gemini + calls.groq / rpm.groq))
  return { cases, repeats, chain, visionChain, rpm, calls, total: calls.gemini + calls.groq, minutes }
}

const providersOf = (specs: ModelSpec[]) => [...new Set(specs.map((s) => s.provider))]
const providerText = (specs: ModelSpec[]) => providersOf(specs).map((p) => PROVIDER_LABEL[p]).join(' + ') || 'không có'

export function planLines(plan: Plan): string[] {
  const used = providersOf([...plan.chain, ...plan.visionChain]).filter((p) => plan.calls[p] > 0)
  const breakdown = used.map((p) => `${PROVIDER_LABEL[p]} ${plan.calls[p]}`).join(', ')
  const rpmText = used.map((p) => `${plan.rpm[p]} request/phút (${PROVIDER_LABEL[p]})`).join(', ')
  return [
    `Chuỗi chat: ${plan.chain.map((s) => s.model).join(' → ')} · đọc ảnh (ca 15, 16): ${plan.visionChain.map((s) => s.model).join(' → ') || 'không có'}`,
    `Mỗi ca chạy ${plan.repeats} lần, đạt khi ≥ ${majorityOf(plan.repeats)}/${plan.repeats} lần đạt.`,
    ...plan.cases.map((c) => {
      const v = c.vision.gemini + c.vision.groq
      const perRun = c.chat + v
      return `  Ca ${String(c.id).padStart(2, '0')}: ${perRun} request/lần${v ? ` (${c.chat} chat + ${v} đọc ảnh)` : ''} × ${plan.repeats} = ${perRun * plan.repeats}`
    }),
    `Sẽ gọi khoảng ${plan.total} request (${breakdown}), mất khoảng ${plan.minutes} phút ở ${rpmText}.`,
    `Đếm bằng cách chạy mỗi ca một lần với AI giả; chưa tính thử lại (tối đa ${MAX_RETRIES} lần mỗi request khi 429/503/quá giờ, mỗi request chờ tối đa ${CALL_BUDGET_MS / 1000} giây) và chuyển model dự phòng.`,
  ]
}

type RunStatus = 'pass' | 'fail'
interface RunRecord {
  status: RunStatus
  detail: string
  models: string[]
}
type Verdict = 'pass' | 'fail' | 'not-run' | 'incomplete'
interface CaseRecord {
  id: number
  runs: RunRecord[]
  verdict: Verdict
}

const VERDICT_TEXT: Record<Verdict, string> = {
  pass: '✓ đạt',
  fail: '✗ không đạt',
  'not-run': '— chưa chạy (hết hạn mức)',
  incomplete: '— chưa đủ lần chạy (hết hạn mức), không tính là đạt',
}

const fmtUtc = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
const pad = (id: number) => String(id).padStart(2, '0')

/** Tạm thay console để mọi dòng server in ra (ví dụ "[llm] ... lỗi (...)") cũng đi qua redact(). */
async function withRedactedConsole<T>(env: Env, fn: () => Promise<T>): Promise<T> {
  const methods = ['log', 'info', 'warn', 'error'] as const
  const saved = methods.map((m) => console[m])
  methods.forEach((m, i) => {
    console[m] = (...args: unknown[]) => saved[i].call(console, redact(args.map((a) => (a instanceof Error ? a.message : String(a))).join(' '), env))
  })
  try {
    return await fn()
  } finally {
    methods.forEach((m, i) => (console[m] = saved[i]))
  }
}

export async function main(deps: LiveDeps): Promise<number> {
  return withRedactedConsole(deps.env, () => run(deps))
}

async function run(deps: LiveDeps): Promise<number> {
  const log = (line: string) => deps.log(redact(line, deps.env))
  const fail = (message: string) => {
    log(message)
    for (const line of USAGE) log(line)
    return 2
  }
  const opts = parseArgs(deps.argv ?? [])
  if ('error' in opts) return fail(`eval:live: ${opts.error}`)
  const provider = deps.env.EVAL_PROVIDER?.trim().toLowerCase() || undefined
  if (provider && provider !== 'gemini' && provider !== 'groq') return fail(`eval:live: EVAL_PROVIDER="${deps.env.EVAL_PROVIDER}" không hợp lệ (gemini hoặc groq).`)
  const repeats = parseRepeats(deps.env.EVAL_REPEATS)
  if (repeats === null) return fail(`eval:live: EVAL_REPEATS="${deps.env.EVAL_REPEATS}" phải là số nguyên 1..10.`)
  const rpm = parseRpm(deps.env.EVAL_RPM)
  if (rpm === null) return fail(`eval:live: EVAL_RPM="${deps.env.EVAL_RPM}" phải là số trong khoảng 1..600.`)
  const env: Env = { ...deps.env, ...(provider ? { LLM_PROVIDER: provider } : {}) }
  const ids = opts.cases ?? liveIds()

  if (opts.dryRun) {
    // Chưa có key: lập kế hoạch như khi đã đặt key của bên đã chọn (bỏ trống EVAL_PROVIDER = cả hai, chuỗi như server).
    const keyed = KEY_NAMES.some((k) => (env[k] ?? '').trim() !== '')
    const planEnv: Env = keyed
      ? env
      : { ...env, ...(provider !== 'groq' ? { GEMINI_API_KEY: 'dry-run' } : {}), ...(provider !== 'gemini' ? { GROQ_API_KEY: 'dry-run' } : {}) }
    if (chatChainSpecs(planEnv).length === 0) return fail(`eval:live --dry-run: EVAL_PROVIDER=${provider} nhưng chưa có key của bên đó.`)
    log(`eval:live --dry-run: không gọi AI nào${keyed ? '' : ' (chưa có key: lập kế hoạch như khi đã đặt key)'}. Nhà cung cấp: ${providerText(chatChainSpecs(planEnv))}.`)
    const plan = await measurePlan(planEnv, ids, repeats, rpm)
    for (const line of planLines(plan)) log(line)
    log(`Chạy thật tốn hạn mức trên key của bạn; kết quả ghi vào ${REPORT_PATH}, người chạy tự dán vào docs/scorecard.md.`)
    return 0
  }

  if (!hasLiveKey(env)) {
    for (const line of USAGE) log(line)
    return 2
  }
  if (chatChainSpecs(env).length === 0) return fail(`eval:live: EVAL_PROVIDER=${provider} nhưng chưa có key của bên đó.`)

  const clock = deps.clock ?? realClock
  const random = deps.random ?? Math.random
  const stats = createStats()
  const pacing: PacingContext = { pacer: createPacer(rpm, clock), clock, random, stats, log }
  const startedAt = clock.now()
  const plan = await measurePlan(env, ids, repeats, rpm)
  log(`eval:live: AI thật (${providerText(plan.chain)}), ${new Date(startedAt).toISOString()}`)
  for (const line of planLines(plan)) log(line)

  const { llm, chain } = buildLiveLlm(env, pacing, deps)
  const { http } = guestApp(llm, { vision: null, guestTurns: 1000 })
  const badEnv: Env = Object.fromEntries(Object.entries(env).map(([k, v]) => [k, KEY_NAMES.includes(k as (typeof KEY_NAMES)[number]) && v ? BAD_KEY : v]))
  const ctx: CheckContext = {
    http,
    llm,
    async createBadKeyVision() {
      const { vision, reserve } = buildCountedVision(badEnv, pacing, deps)
      await reserve()
      return vision
    },
    async createVision() {
      const { vision, reserve } = buildCountedVision(env, pacing, deps)
      await reserve()
      return vision
    },
    createSampleImage: deps.createSampleImage ?? chatPng,
  }
  const allExhausted = () => chain.every((s) => stats.exhausted.has(s.model))
  const runOnce = async (id: number): Promise<RunRecord> => {
    stats.run = { used: new Set(), deferredMs: 0 }
    try {
      const r = await LIVE_CHECKS[id](ctx)
      return { status: r.ok ? 'pass' : 'fail', detail: r.detail, models: [...stats.run.used] }
    } catch (err) {
      return { status: 'fail', detail: `lỗi: ${(err as Error).message}`, models: [...stats.run.used] }
    }
  }

  const records: CaseRecord[] = []
  let quotaStop = false
  for (const id of ids) {
    if (quotaStop) break
    const runs: RunRecord[] = []
    log(`Ca ${pad(id)}:`)
    for (let i = 1; i <= repeats; i++) {
      if (allExhausted()) {
        quotaStop = true
        break
      }
      let r = await runOnce(id)
      if (r.status === 'fail' && stats.run.deferredMs > 0 && !allExhausted()) {
        const wait = stats.run.deferredMs
        log(`  lần ${i}/${repeats}: nhà cung cấp bảo chờ ${Math.ceil(wait / 1000)} giây; chờ rồi chạy lại lần này một lần.`)
        stats.waitedMs += wait
        await clock.sleep(wait)
        r = await runOnce(id)
      }
      if (r.status === 'fail' && allExhausted()) {
        quotaStop = true
        log(`  lần ${i}/${repeats}: — không tính (mọi model trong chuỗi đã hết hạn mức): ${r.detail}`)
        break
      }
      runs.push(r)
      log(`  lần ${i}/${repeats}: ${r.status === 'pass' ? '✓' : '✗'} ${r.detail}${r.models.length ? ` (model: ${r.models.join(', ')})` : ''}`)
    }
    const passes = runs.filter((r) => r.status === 'pass').length
    const verdict: Verdict = runs.length === repeats ? (passes >= majorityOf(repeats) ? 'pass' : 'fail') : runs.length === 0 ? 'not-run' : 'incomplete'
    records.push({ id, runs, verdict })
    log(`  → Ca ${pad(id)}: ${VERDICT_TEXT[verdict]} (${passes}/${runs.length} lần đạt)`)
  }
  for (const id of ids.slice(records.length)) records.push({ id, runs: [], verdict: 'not-run' })

  const finishedAt = clock.now()
  const passed = records.filter((r) => r.verdict === 'pass').length
  const usedModels = [...new Set(records.flatMap((r) => r.runs.flatMap((x) => x.models)))]
  const notRun = records.filter((r) => r.verdict === 'not-run' || r.verdict === 'incomplete').map((r) => r.id)
  const headline = `Live: ${passed}/${records.length} ca đạt (đa số ${majorityOf(repeats)}/${repeats} lần chạy), provider ${providerText(plan.chain)}, model ${usedModels.join(', ') || 'chưa có model nào trả lời'}, ngày ${fmtUtc(startedAt)}`
  const totals = `Request thật: ${totalCalls(stats)} (Gemini ${stats.calls.gemini}, Groq ${stats.calls.groq}; ước tính trước khi chạy ${plan.total}), thử lại ${stats.retries} lần, chờ ${Math.round(stats.waitedMs / 1000)} giây, tổng ${((finishedAt - startedAt) / 60_000).toFixed(1)} phút.`

  const report = [
    headline,
    '',
    '# Báo cáo `npm run eval:live`',
    '',
    `- Bắt đầu: ${fmtUtc(startedAt)} · xong: ${fmtUtc(finishedAt)}`,
    `- Nhà cung cấp: ${providerText(plan.chain)}${provider ? ` (EVAL_PROVIDER=${provider})` : ''}`,
    `- Chuỗi chat đã cấu hình: ${chain.map((s) => s.model).join(' → ')}`,
    `- Model đã thật sự trả lời: ${usedModels.join(', ') || 'chưa có'}`,
    `- Đọc ảnh (ca 15 key thật, ca 16 cố ý dùng key sai): ${plan.visionChain.map((s) => s.model).join(' → ') || 'không có'}`,
    `- Mỗi ca chạy ${repeats} lần, đạt khi ≥ ${majorityOf(repeats)} lần đạt và đủ ${repeats} lần chạy`,
    `- Nhịp: ${providersOf([...plan.chain, ...plan.visionChain]).map((p) => `${PROVIDER_LABEL[p]} ${rpm[p]} request/phút`).join(', ')}`,
    `- ${totals}`,
    ...(quotaStop ? [`- **Hết hạn mức giữa chừng.** Ca chưa chạy hoặc chưa đủ lần chạy (không tính là đạt): ${notRun.join(', ')}`] : []),
    '',
    '| Ca | Kết quả | Lần đạt |',
    '|---|---|---|',
    ...records.map((r) => `| ${pad(r.id)} | ${VERDICT_TEXT[r.verdict]} | ${r.runs.filter((x) => x.status === 'pass').length}/${r.runs.length} |`),
    '',
    '## Từng lần chạy',
    ...records.flatMap((r) => [
      '',
      `### Ca ${pad(r.id)}`,
      ...(r.runs.length
        ? r.runs.map((x, i) => `- Lần ${i + 1}: ${x.status === 'pass' ? '✓' : '✗'} ${x.detail}${x.models.length ? ` (model: ${x.models.join(', ')})` : ''}`)
        : ['- Chưa chạy (hết hạn mức).']),
    ]),
    '',
    'Kết quả đổi theo model và thời điểm. Script không sửa `docs/scorecard.md`: người chạy dán dòng đầu và bảng trên vào đó.',
    '',
  ].join('\n')
  ;(deps.writeReport ?? ((path, text) => writeFileSync(path, text)))(REPORT_PATH, redact(report, deps.env))

  log(totals)
  if (quotaStop) log(`Hết hạn mức giữa chừng: ca ${notRun.join(', ')} chưa chạy đủ, không tính là đạt. Chờ hạn mức làm mới rồi chạy lại (--case ${notRun.join(',')}).`)
  log(`Báo cáo: ${REPORT_PATH}`)
  log(headline)
  if (quotaStop) return 3
  return passed === records.length ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (existsSync('.env')) loadEnvFile('.env')
  main({ env: process.env, argv: process.argv.slice(2), log: (line) => console.log(line) }).then((code) => process.exit(code))
}
