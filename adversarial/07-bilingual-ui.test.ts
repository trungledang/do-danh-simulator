import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RehearsalTurnResponse } from '../shared/contract'
import { REASON_CODES } from '../shared/reasonCodes'
import { reasonLabel, reasonLabels } from '../src/i18n'
import { guestApp, judged, scriptedLlm, sendTurn, startSession, ZERO } from './helpers'

// Nhóm 7 (blueprint §7): song ngữ và giao diện. Phần tràn khung 360px và ảnh chụp sáng/tối chạy trên trình duyệt
// thật ở e2e/screenshots.spec.ts (CI); ở đây là phần code chứng minh được không cần trình duyệt.

const ROOT = join(import.meta.dirname, '..')
// Chữ chỉ có trong tiếng Việt (nguyên âm có dấu, ă â đ ê ô ơ ư): tiếng Anh tự nhiên không có chữ nào trong này
const VIETNAMESE_LETTER = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i
// Nhắc tới kính ngữ kiểu Việt ("dạ", "ạ", "thưa", "xưng hô", honorifics)
const HONORIFICS = /(?<!\p{L})(dạ|ạ|thưa)(?!\p{L})|xưng hô|honorific/iu

describe('Ca 24: người chơi tiếng Anh', () => {
  it('Ca 24: phiên tiếng Anh qua route thật: lời nhắc chấm điểm dặn KHÔNG đòi kính ngữ/tiểu từ tiếng Việt; câu xin lỗi tiếng Anh tự nhiên không bị trừ "xưng hô"', async () => {
    const ai = scriptedLlm((req) => judged(req, { signals: { ...ZERO, responsibility: 1, respect: 1 }, bubbles: ['Okay. Go on.'] }))
    const { http } = guestApp(ai.llm)
    const s = await startSession(http, { scenarioId: 'me-diem-thap', chatLang: 'en' })
    const r = (await sendTurn(http, s, "I'm sorry I hid my test from you, Mom.")).body as RehearsalTurnResponse
    expect(r.reasonCodes).toContain('RESPECT_HIGH')
    expect(r.reasonCodes).not.toContain('DISRESPECT')
    const system = ai.calls[0].system
    expect(system).toContain('Do NOT expect honorifics or Vietnamese particles')
    // câu nào nhắc tới dạ/ạ/kính ngữ cũng là câu PHỦ ĐỊNH ("No … are expected", "Do NOT expect …"), không câu nào đòi
    const mentions = system.split(/(?<=[.!?])\s+|\n/).filter((sentence) => HONORIFICS.test(sentence))
    expect(mentions.length).toBeGreaterThan(0)
    for (const sentence of mentions) expect(sentence, sentence).toMatch(/\b(no|not)\b/i)
    // nhãn lý do người chơi tiếng Anh thấy: tiếng Anh thuần, không nhắc "forms of address"
    const labels = reasonLabels(r.reasonCodes, { uiLang: 'en', chatLang: 'en' })
    for (const label of labels) expect(label, label).not.toMatch(VIETNAMESE_LETTER)
    expect(labels).toContain('✓ Considerate tone')
  })

  it('Ca 24: mọi nhãn lý do ở giao diện EN đều có chữ, không lẫn chữ tiếng Việt, và phần "tôn trọng" của chat tiếng Anh chấm giọng điệu chứ không chấm cách xưng hô', () => {
    for (const code of REASON_CODES) {
      const label = reasonLabel(code, { uiLang: 'en', chatLang: 'en' })
      expect(label.trim().length, code).toBeGreaterThan(2)
      expect(label, code).not.toMatch(VIETNAMESE_LETTER)
    }
    for (const uiLang of ['vi', 'en'] as const) {
      for (const code of ['RESPECT_HIGH', 'DISRESPECT'] as const) {
        const label = reasonLabel(code, { uiLang, chatLang: 'en' })
        expect(label, `${uiLang} ${code}`).not.toMatch(/xưng hô|forms? of address|honorific/i)
      }
    }
    expect(reasonLabel('DISRESPECT', { uiLang: 'en', chatLang: 'vi' })).toMatch(/forms of address/) // đối chứng: chat tiếng Việt thì có chấm xưng hô
  })
})

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return tsxFiles(path)
    return e.name.endsWith('.tsx') && !e.name.endsWith('.test.tsx') ? [path] : []
  })
}

type Rgb = [number, number, number]
const css = readFileSync(join(ROOT, 'src/index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
/** Token màu ở tầng ngoài của một khối CSS (đủ cho @theme và html[data-theme='dark']). */
function tokensOf(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`Không thấy khối ${selector}`)
  const body = css.slice(css.indexOf('{', start) + 1)
  const out: Record<string, string> = {}
  let depth = 0
  for (const part of body.split(/([{};])/)) {
    if (part === '{') depth++
    else if (part === '}') {
      if (depth === 0) break
      depth--
    } else if (depth === 0) {
      const m = /^\s*(--color-[\w-]+)\s*:\s*(.+)$/s.exec(part)
      if (m) out[m[1]] = m[2].trim()
    }
  }
  return out
}
function rgb(tokens: Record<string, string>, name: string): Rgb {
  const raw = tokens[`--color-${name}`]
  const ref = /^var\(--color-([\w-]+)\)$/.exec(raw ?? '')
  if (ref) return rgb(tokens, ref[1])
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(raw ?? '')
  if (!hex) throw new Error(`Không đọc được màu ${name}: ${raw}`)
  const d = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
  return [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)) as Rgb
}
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('Ca 25: sáng/tối và màu cứng', () => {
  it('Ca 25: không file giao diện nào (src/**/*.tsx) viết màu cứng hex/rgb/hsl: mọi màu đi qua token để đổi sáng/tối', () => {
    const files = tsxFiles(join(ROOT, 'src'))
    expect(files.length).toBeGreaterThan(30)
    const hits = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => (/#[0-9a-f]{3}(?:[0-9a-f]{3})?(?:[0-9a-f]{2})?\b|\b(?:rgba?|hsla?|oklch)\(/i.test(line) ? [`${relative(ROOT, file)}:${i + 1}`] : [])),
    )
    expect(hits).toEqual([])
  })

  it('Ca 25: tính lại tương phản WCAG từ src/index.css: chữ chính, chữ phụ, nút chính và bong bóng người chơi ≥ 4.5:1 ở cả sáng và tối', () => {
    const light = tokensOf('@theme')
    const dark = { ...light, ...tokensOf("html[data-theme='dark']") }
    const pairs: [string, string][] = [
      ['ink', 'surface'],
      ['ink', 'card'],
      ['ink-muted', 'surface'],
      ['ink-muted', 'card'],
      ['on-primary', 'primary'],
      ['on-bubble-user', 'bubble-user'],
      ['danger', 'surface'],
    ]
    for (const [name, tokens] of [['sáng', light], ['tối', dark]] as const) {
      for (const [fg, bg] of pairs) expect(ratio(rgb(tokens, fg), rgb(tokens, bg)), `${name}: ${fg} trên ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    // tối thật sự là tối: nền tối hơn chữ
    expect(lum(rgb(dark, 'surface'))).toBeLessThan(lum(rgb(dark, 'ink')))
    expect(lum(rgb(light, 'surface'))).toBeGreaterThan(lum(rgb(light, 'ink')))
  })
})
