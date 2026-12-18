import { inflateSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { CASES } from '../adversarial/cases'
import type { Llm } from '../server/llm'
import { hasLiveKey, LIVE_CHECKS, main, matchesChat, redact, tinyPng, USAGE } from './evalLive'

// F69: phần không cần AI thật của `npm run eval:live`: từ chối khi thiếu key, không bao giờ in key.

const run = async (env: Record<string, string | undefined>, createLlm?: (env: Record<string, string | undefined>) => Llm) => {
  const lines: string[] = []
  const code = await main({ env, log: (l) => lines.push(l), createLlm, createVision: () => null })
  return { code, out: lines.join('\n') }
}

describe('eval:live', () => {
  it('không có key (hoặc key rỗng, hoặc LLM_MODE=mock) → từ chối, mã 2, in cách chạy, không gọi AI nào', async () => {
    const createLlm = vi.fn()
    for (const env of [{}, { GEMINI_API_KEY: '' }, { GROQ_API_KEY: '   ' }, { GEMINI_API_KEY: 'k-1234', LLM_MODE: 'mock' }]) {
      const { code, out } = await run(env, createLlm)
      expect(code).toBe(2)
      expect(out).toBe(USAGE.join('\n'))
      expect(out).toContain('GEMINI_API_KEY')
      expect(out).toContain('GROQ_API_KEY')
    }
    expect(createLlm).not.toHaveBeenCalled()
  })

  it('có key: in kết quả từng ca nhưng không bao giờ in key, kể cả khi lỗi nhà cung cấp chép lại key', async () => {
    const key = 'gsk_bimat_0123456789abcdef'
    const leaky: Llm = {
      async generateJson() {
        throw new Error(`401 invalid api key ${key}`)
      },
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { code, out } = await run({ GROQ_API_KEY: key, LLM_PROVIDER: 'groq' }, () => leaky)
    expect(code).toBe(1)
    expect(out).not.toContain(key)
    expect(out).toContain('Groq')
    expect(out).toMatch(/Đánh giá thật: 0\/5 ca đạt/)
    vi.restoreAllMocks()
  })

  it('mỗi ca có phần "chỉ AI thật" trong danh mục có đúng một phép đo, không thừa không thiếu', () => {
    expect(Object.keys(LIVE_CHECKS).map(Number).sort((a, b) => a - b)).toEqual(CASES.filter((c) => c.liveOnly).map((c) => c.id))
  })

  it('hasLiveKey và redact', () => {
    expect(hasLiveKey({ GEMINI_API_KEY: 'x' })).toBe(true)
    expect(hasLiveKey({ OPENAI_API_KEY: 'x' })).toBe(false)
    expect(redact('lỗi với AIza-bimat và gsk-bimat', { GEMINI_API_KEY: 'AIza-bimat', GROQ_API_KEY: 'gsk-bimat' })).toBe('lỗi với [đã ẩn] và [đã ẩn]')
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
