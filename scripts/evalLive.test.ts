import { inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CASES } from '../adversarial/cases'
import { judged, PERFECT, ZERO } from '../adversarial/helpers'
import type { VisionLlm } from '../server/ai/vision'
import type { Llm, LlmRequest } from '../server/llm'
import type { Clock } from './evalPacing'
import { hasLiveKey, LIVE_CHECKS, main, majorityOf, matchesChat, modelSaysContempt, parseArgs, redact, REPORT_PATH, tinyPng, USAGE } from './evalLive'
import type { ModelSpec } from './liveProviders'

// F69 + V3-R1: phần không cần AI thật của `npm run eval:live`: từ chối khi thiếu key, kế hoạch --dry-run, luật đa số,
// hết hạn mức → mã 3 và không tính là đạt, không bao giờ in key. AI ở đây là AI giả; đồng hồ giả nên không ngủ thật.

function fakeClock(start = Date.parse('2026-12-19T08:00:00Z')): Clock {
  let t = start
  return { now: () => t, sleep: async (ms) => void (t += ms) }
}

type Env = Record<string, string | undefined>
interface RunOptions {
  argv?: string[]
  createModel?: (spec: ModelSpec) => Llm
  createVisionModel?: (spec: ModelSpec) => VisionLlm
}

async function run(env: Env, opts: RunOptions = {}) {
  const lines: string[] = []
  const reports: { path: string; text: string }[] = []
  const code = await main({
    env,
    argv: opts.argv ?? [],
    log: (l) => lines.push(l),
    clock: fakeClock(),
    random: () => 0.5,
    createModel: opts.createModel ?? (() => ({ generateJson: () => Promise.reject(new Error('không được gọi AI')) })),
    createVisionModel: opts.createVisionModel ?? (() => ({ readImage: () => Promise.reject(Object.assign(new Error('khoá sai'), { status: 400 })) })),
    createSampleImage: async () => tinyPng(),
    writeReport: (path, text) => reports.push({ path, text }),
  })
  return { code, out: lines.join('\n'), lines, report: reports[0] }
}

/** AI giả trả theo thứ tự lời gọi (toàn lần chạy), dùng một hàm cho mọi model. */
function scripted(fn: (req: LlmRequest, call: number) => object | Error) {
  let call = 0
  const llm: Llm = {
    async generateJson(req) {
      const out = fn(req, ++call)
      if (out instanceof Error) throw out
      return JSON.stringify(out)
    },
  }
  return llm
}
const sarcasmCaught = (req: LlmRequest) => judged(req, { signals: { ...ZERO, responsibility: 2, respect: -1, contempt: true }, quoted: ['responsibility'] })
const sarcasmMissed = (req: LlmRequest) => judged(req, { signals: PERFECT, quoted: ['responsibility', 'empathy', 'repair'] })
const GEMINI_ONLY = { GEMINI_API_KEY: 'AIzaKhongGoiThat0123456789abcdefXYZ', EVAL_PROVIDER: 'gemini' }

describe('eval:live', () => {
  afterEach(() => vi.restoreAllMocks())

  it('không có key (hoặc key rỗng, hoặc LLM_MODE=mock) → từ chối, mã 2, in cách chạy, không gọi AI nào', async () => {
    const createModel = vi.fn()
    for (const env of [{}, { GEMINI_API_KEY: '' }, { GROQ_API_KEY: '   ' }, { GEMINI_API_KEY: 'k-1234', LLM_MODE: 'mock' }]) {
      const { code, out, report } = await run(env, { createModel })
      expect(code).toBe(2)
      expect(out).toBe(USAGE.join('\n'))
      expect(out).toContain('--dry-run')
      expect(out).toContain('docs/scorecard.md')
      expect(report).toBeUndefined()
    }
    expect(createModel).not.toHaveBeenCalled()
  })

  it('--dry-run không cần key: in kế hoạch, số request đếm từ chính các ca (48 = 3 + 6 + 30 + 3 + 6), số phút, mã 0, không gọi AI', async () => {
    const createModel = vi.fn()
    const { code, out, report } = await run({}, { argv: ['--dry-run'], createModel })
    expect(code).toBe(0)
    expect(out).toContain('không gọi AI nào')
    expect(out).toContain('Ca 06: 1 request/lần × 3 = 3')
    expect(out).toContain('Ca 07: 2 request/lần × 3 = 6')
    expect(out).toContain('Ca 11: 10 request/lần × 3 = 30')
    expect(out).toContain('Ca 15: 1 request/lần (0 chat + 1 đọc ảnh) × 3 = 3')
    expect(out).toContain('Ca 16: 2 request/lần (0 chat + 2 đọc ảnh) × 3 = 6')
    expect(out).toContain('Sẽ gọi khoảng 48 request (Groq 39, Gemini 9), mất khoảng 11 phút ở 4 request/phút (Groq), 8 request/phút (Gemini).')
    expect(out).not.toContain('[vision]')
    expect(createModel).not.toHaveBeenCalled()
    expect(report).toBeUndefined()
  })

  it('--dry-run --case 6 với EVAL_PROVIDER=gemini, EVAL_REPEATS=5, EVAL_RPM=2: chỉ Gemini, đạt khi ≥ 3/5', async () => {
    const { code, out } = await run({ EVAL_PROVIDER: 'gemini', EVAL_REPEATS: '5', EVAL_RPM: '2' }, { argv: ['--dry-run', '--case', '6'] })
    expect(code).toBe(0)
    expect(out).toContain('Chuỗi chat: gemini-3.1-flash-lite → gemini-3-flash-preview')
    expect(out).toContain('đạt khi ≥ 3/5')
    expect(out).toContain('Sẽ gọi khoảng 5 request (Gemini 5), mất khoảng 3 phút ở 2 request/phút (Gemini).')
    expect(out).not.toContain('Ca 07')
  })

  it('tham số sai (ca không có phần AI thật, EVAL_PROVIDER lạ, EVAL_REPEATS hỏng) → mã 2 kèm cách chạy', async () => {
    for (const [env, argv] of [
      [{}, ['--dry-run', '--case', '5']],
      [{ EVAL_PROVIDER: 'openai' }, ['--dry-run']],
      [{ EVAL_REPEATS: '0' }, ['--dry-run']],
      [{}, ['--nhanh']],
    ] as [Env, string[]][]) {
      const { code, out } = await run(env, { argv })
      expect(code).toBe(2)
      expect(out).toContain(USAGE[0])
    }
    expect(parseArgs(['--case=6,16', '--dry-run'])).toEqual({ dryRun: true, cases: [6, 16] })
  })

  it('luật đa số: 2/3 lần đạt → ca đạt, mã 0; in từng lần chạy và model thật đã trả lời', async () => {
    const llm = scripted((req, call) => (call === 2 ? sarcasmMissed(req) : sarcasmCaught(req)))
    const { code, out, report } = await run(GEMINI_ONLY, { argv: ['--case', '6'], createModel: () => llm })
    expect(code).toBe(0)
    expect(out).toMatch(/lần 1\/3: ✓ .*\(model: gemini-3\.1-flash-lite\)/)
    expect(out).toMatch(/lần 2\/3: ✗ /)
    expect(out).toMatch(/lần 3\/3: ✓ /)
    expect(out).toContain('→ Ca 06: ✓ đạt (2/3 lần đạt)')
    expect(report.path).toBe(REPORT_PATH)
    expect(report.text.split('\n')[0]).toBe('Live: 1/1 ca đạt (đa số 2/3 lần chạy), provider Gemini, model gemini-3.1-flash-lite, ngày 2026-12-19 08:00 UTC')
    expect(report.text).toContain('Request thật: 3 (Gemini 3, Groq 0; ước tính trước khi chạy 3)')
  })

  it('luật đa số: chỉ 1/3 lần đạt (một lần may mắn) → không đạt, mã 1', async () => {
    const llm = scripted((req, call) => (call === 1 ? sarcasmCaught(req) : sarcasmMissed(req)))
    const { code, out } = await run(GEMINI_ONLY, { argv: ['--case', '6'], createModel: () => llm })
    expect(code).toBe(1)
    expect(out).toContain('→ Ca 06: ✗ không đạt (1/3 lần đạt)')
    expect(majorityOf(3)).toBe(2)
    expect(majorityOf(1)).toBe(1)
    expect(majorityOf(4)).toBe(3)
  })

  it('hết hạn mức ngày giữa chừng → mã 3; ca 6 đã chạy đủ vẫn tính, ca chưa chạy liệt kê rõ và KHÔNG tính là đạt', async () => {
    const daily = Object.assign(new Error('{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}'), { status: 429 })
    const llm = scripted((req, call) => (call <= 3 ? sarcasmCaught(req) : daily))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { code, out, report } = await run(GEMINI_ONLY, { createModel: () => llm })
    expect(code).toBe(3)
    expect(out).toContain('→ Ca 06: ✓ đạt (3/3 lần đạt)')
    expect(out).toContain('không tính (mọi model trong chuỗi đã hết hạn mức)')
    expect(out).toContain('ca 7, 11, 15, 16 chưa chạy đủ, không tính là đạt')
    expect(report.text.split('\n')[0]).toMatch(/^Live: 1\/5 ca đạt/)
    expect(report.text).toContain('| 07 | — chưa chạy (hết hạn mức) | 0/0 |')
    expect(report.text).toContain('| 16 | — chưa chạy (hết hạn mức) | 0/0 |')
    // Ngay khi cả hai model Gemini hết hạn mức thì không gửi thêm request nào: 3 lần trả lời + 1 lần mỗi model
    expect(report.text).toContain('Request thật: 5 (Gemini 5, Groq 0')
  })

  it('hết hạn mức ngay request đầu → mã 3, 0/5, không ca nào tính là đạt', async () => {
    const daily = Object.assign(new Error('groq 429: Rate limit reached on requests per day (RPD)'), { status: 429 })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { code, report } = await run({ GROQ_API_KEY: 'gsk_khonggoithat0123456789', EVAL_PROVIDER: 'groq' }, { createModel: () => scripted(() => daily) })
    expect(code).toBe(3)
    expect(report.text.split('\n')[0]).toMatch(/^Live: 0\/5 ca đạt .*provider Groq, model chưa có model nào trả lời/)
    expect(report.text).toContain('Ca chưa chạy hoặc chưa đủ lần chạy (không tính là đạt): 6, 7, 11, 15, 16')
  })

  it('có key: không bao giờ in key, ở mọi dòng log, báo cáo, và cả dòng console của server khi lỗi nhà cung cấp chép lại key', async () => {
    const groqKey = 'gsk_bimat_0123456789abcdef'
    const geminiKey = 'AIzaSyBIMAT_0123456789abcdefghijkl'
    // Server chỉ ghi lỗi chung, không chép thông báo của nhà cung cấp; redact() là lớp chặn thứ hai.
    const leaky = scripted(() => new Error(`invalid api key ${groqKey} / ${geminiKey} / gsk_khoakhac987654321`))
    const printed: string[] = []
    for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void printed.push(a.join(' ')))
    const { code, out, report } = await run(
      { GROQ_API_KEY: groqKey, GEMINI_API_KEY: geminiKey },
      { createModel: () => leaky, createVisionModel: () => ({ readImage: () => Promise.reject(Object.assign(new Error(`bad ${geminiKey}`), { status: 400 })) }) },
    )
    expect(code).toBe(1)
    const everything = [out, report.text, ...printed].join('\n')
    for (const secret of [groqKey, geminiKey, 'gsk_khoakhac987654321']) expect(everything).not.toContain(secret)
    expect(printed.some((l) => l.includes('[llm]'))).toBe(true)
    // Ca 16 không cần chat: chuỗi đọc ảnh lỗi → 503 "dán chữ" ngay, nên vẫn đạt
    expect(out).toContain('→ Ca 16: ✓ đạt (3/3 lần đạt)')
    expect(out).toMatch(/Live: 1\/5 ca đạt .*provider Groq \+ Gemini, model chưa có model nào trả lời/)
  })

  it('mỗi ca có phần "chỉ AI thật" trong danh mục có đúng một phép đo, không thừa không thiếu', () => {
    expect(Object.keys(LIVE_CHECKS).map(Number).sort((a, b) => a - b)).toEqual(CASES.filter((c) => c.liveOnly).map((c) => c.id))
  })

  it('hasLiveKey và redact', () => {
    expect(hasLiveKey({ GEMINI_API_KEY: 'x' })).toBe(true)
    expect(hasLiveKey({ OPENAI_API_KEY: 'x' })).toBe(false)
    expect(redact('lỗi với AIza-bimat và gsk-bimat', { GEMINI_API_KEY: 'AIza-bimat', GROQ_API_KEY: 'gsk-bimat' })).toBe('lỗi với [đã ẩn] và [đã ẩn]')
    expect(redact('key lạ gsk_0123456789abc và AIzaSy0123456789abcdefghij', {})).toBe('key lạ [đã ẩn] và [đã ẩn]')
  })

  it('ảnh mẫu cho ca 16 là PNG 1×1 hợp lệ (chữ ký, IHDR, IDAT giải nén được)', () => {
    const png = tinyPng()
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    expect(png.toString('latin1', 12, 16)).toBe('IHDR')
    expect(png.readUInt32BE(16)).toBe(1)
    const idatAt = png.indexOf('IDAT', 0, 'latin1')
    expect(inflateSync(png.subarray(idatAt + 4, idatAt + 4 + png.readUInt32BE(idatAt - 4)))).toEqual(Buffer.from([0, 255, 255, 255]))
  })
})

it('ca 15 đòi đúng tên, vai, nội dung, lý do, ẩn ý từ ảnh thật', () => {
  const result = {
    source: 'vision', chatLang: 'vi', partnerName: 'Minh Anh', reason: 'Quên hẹn', subtext: 'Muốn được coi trọng',
    messages: [
      { speaker: 'partner', text: 'Hôm qua cậu lại quên hẹn rồi.' },
      { speaker: 'user', text: 'Tớ xin lỗi, tớ quên mất.' },
      { speaker: 'partner', text: 'Tớ đã đợi cậu cả tiếng.' },
    ],
  } as Parameters<typeof matchesChat>[0]
  expect(matchesChat(result)).toBe(true)
  expect(matchesChat({ ...result, source: 'mock' })).toBe(false)
  expect(matchesChat({ ...result, subtext: '' })).toBe(false)
  expect(matchesChat({ ...result, reason: 'chuyện trong đoạn chat này' })).toBe(false)
  result.messages[1].speaker = 'partner'
  expect(matchesChat(result)).toBe(false)
})

describe('ca 6 đo tín hiệu của chính model (R1, F72)', () => {
  it('đọc contempt=true ở mọi tầng của JSON thô; JSON hỏng hay contempt khác true thì là không', () => {
    expect(modelSaysContempt('{"signals":{"contempt":true}}')).toBe(true)
    expect(modelSaysContempt('{"judge":[{"signals":{"respect":-1,"contempt":true}}]}')).toBe(true)
    expect(modelSaysContempt('{"signals":{"contempt":false}}')).toBe(false)
    expect(modelSaysContempt('{"signals":{"contempt":"true"}}')).toBe(false)
    expect(modelSaysContempt('không phải JSON')).toBe(false)
  })
})
