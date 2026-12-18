import { describe, expect, it } from 'vitest'

// Vitest trả chuỗi rỗng cho `import '...css?raw'` (không xử lý CSS), nên đọc file thật bằng fs của Node.
// tsconfig.app không có kiểu của Node, nạp động và tự khai kiểu cho đúng một hàm cần dùng.
const { readFileSync } = (await import(/* @vite-ignore */ `node:${'fs'}`)) as { readFileSync: (path: URL, encoding: 'utf8') => string }
const RAW_CSS = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

// W4 (F64): chứng minh tương phản WCAG AA của các cặp token đang dùng, ở cả giao diện sáng và tối,
// bằng cách đọc thẳng src/index.css. Đổi một mã màu làm hỏng tương phản thì `npm test` đỏ.

const CSS = RAW_CSS.replace(/\/\*[\s\S]*?\*\//g, '') // bỏ comment trước (comment có thể chứa dấu ;)

/** Nội dung trong cặp ngoặc nhọn ngay sau `selector`, chỉ lấy các khai báo ở tầng ngoài cùng (bỏ @keyframes). */
function declarationsOf(selector: string): Record<string, string> {
  const start = CSS.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`Không thấy khối ${selector} trong index.css`)
  const out: Record<string, string> = {}
  let depth = 0
  let line = ''
  for (let i = CSS.indexOf('{', start); i < CSS.length; i++) {
    const ch = CSS[i]
    if (ch === '{') {
      depth++
      line = ''
    } else if (ch === '}') {
      depth--
      line = ''
      if (depth === 0) break
    } else if (ch === ';') {
      const match = depth === 1 ? /^\s*(--[\w-]+)\s*:\s*([\s\S]+)$/.exec(line) : null
      if (match) out[match[1]] = match[2].trim()
      line = ''
    } else {
      line += ch
    }
  }
  return out
}

const BASE = declarationsOf('@theme')
const DARK = declarationsOf("html[data-theme='dark']")
const ZALO = declarationsOf("html[data-chat-style='zalo']")

type Rgb = [number, number, number]

/** Giá trị token ra màu RGB 0..255. File đang dùng hex và var(); gặp dạng khác thì báo lỗi để test được viết thêm. */
function resolveColor(tokens: Record<string, string>, name: string, seen: string[] = []): Rgb {
  const raw = tokens[name]
  if (raw === undefined) throw new Error(`Thiếu token ${name}`)
  if (seen.includes(name)) throw new Error(`Token tự tham chiếu vòng: ${[...seen, name].join(' → ')}`)
  const ref = /^var\((--[\w-]+)\)$/.exec(raw)
  if (ref) return resolveColor(tokens, ref[1], [...seen, name])
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw)
  if (!hex) throw new Error(`Chưa đọc được định dạng màu "${raw}" của ${name}`)
  const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1]
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)) as Rgb
}

/** Độ sáng tương đối theo WCAG 2.x */
function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const THEMES = {
  light: { ...BASE },
  dark: { ...BASE, ...DARK },
  'light + zalo': { ...BASE, ...ZALO },
  'dark + zalo': { ...BASE, ...DARK, ...ZALO },
} as const

const SURFACES = ['surface', 'surface-low', 'surface-high', 'card'] as const
const EMOTIONS = ['furious', 'angry', 'sulky', 'softening', 'happy'] as const

// [chữ hoặc nét, nền, lý do]. Chữ thường cần 4.5:1.
const TEXT_PAIRS: [string, string, string][] = [
  ...SURFACES.flatMap((bg) => [
    ['ink', bg, 'chữ chính'],
    ['ink-muted', bg, 'chữ phụ, nút khoá'],
    ['primary', bg, 'nút chữ, nút viền, focus ring'],
  ] as [string, string, string][]),
  ['primary', 'primary-soft', 'chip "điều thầm mong", số tổng đài trong bảng hỗ trợ'],
  ['primary', 'primary-soft-hover', 'số tổng đài khi rê chuột'],
  ['ink-muted', 'primary-soft', 'nút chọn khi rê chuột'],
  ['on-primary', 'primary', 'nút chính, ô chọn đang bật'],
  ['on-primary', 'primary-hover', 'nút chính khi rê chuột'],
  ['on-primary', 'danger', 'nút xoá'],
  ['on-primary', 'danger-hover', 'nút xoá khi rê chuột'],
  ['on-primary', 'emotion-happy', 'badge +điểm'],
  ['on-primary', 'emotion-furious', 'badge −điểm'],
  ['danger', 'surface', 'lỗi'],
  ['danger', 'card', 'lỗi trong thẻ'],
  ...EMOTIONS.flatMap((e) => [
    [`emotion-${e}`, `emotion-${e}-soft`, `chip cảm xúc ${e}`],
    [`emotion-${e}`, 'card', `chữ cảm xúc ${e} trên thẻ`],
  ] as [string, string, string][]),
  ['ink', 'emotion-furious-soft', 'X-Ray đỏ: câu được tô'],
  ['ink', 'emotion-happy-soft', 'X-Ray xanh: câu được tô'],
  ['ink', 'caution-soft', 'X-Ray vàng: câu được tô'],
  ['caution', 'caution-soft', 'chip X-Ray vàng'],
  ['caution', 'card', 'chữ X-Ray vàng trên thẻ'],
  ['on-bubble-user', 'bubble-user', 'bong bóng của người chơi'],
  ['ink', 'card', 'bong bóng của nhân vật'],
  ['on-locked', 'locked', 'khung nhập bị khoá khi bị block'],
  ['night-ink', 'night', 'màn thua'],
  ['night-muted', 'night', 'chữ phụ màn thua'],
  ['night-accent', 'night', 'điểm nhấn màn thua'],
  ['night-ink', 'night-card', 'thẻ màn thua'],
]

// Thành phần không phải chữ (viền ô nhập, rãnh thanh điểm) cần 3:1 (WCAG 1.4.11).
const UI_PAIRS: [string, string, string][] = [
  ['field', 'card', 'viền ô nhập'],
  ['field', 'surface', 'nền công tắc tắt'],
  ...EMOTIONS.map((e) => [`emotion-${e}`, 'track', `thanh điểm ${e} trên rãnh`] as [string, string, string]),
]

describe('tương phản token (WCAG AA) ở cả sáng và tối', () => {
  it('đọc được index.css: có khối sáng, tối và zalo', () => {
    expect(Object.keys(BASE).length).toBeGreaterThan(30)
    expect(Object.keys(DARK).length).toBeGreaterThan(20)
    expect(ZALO['--color-bubble-user']).toBeDefined()
  })

  it('giao diện tối định nghĩa lại mọi token màu dùng làm nền sáng hoặc chữ đậm', () => {
    const lightOnly = Object.keys(BASE).filter((k) => k.startsWith('--color-') && /^#/.test(BASE[k]))
    const keptOnPurpose = ['--color-night', '--color-night-card', '--color-night-ink', '--color-night-muted', '--color-night-accent', '--color-zalo', '--color-on-zalo']
    expect(lightOnly.filter((k) => !(k in DARK) && !keptOnPurpose.includes(k))).toEqual([])
  })

  for (const [themeName, tokens] of Object.entries(THEMES)) {
    it.each(TEXT_PAIRS)(`${themeName}: chữ %s trên %s ≥ 4.5:1 (%s)`, (fg, bg) => {
      const ratio = contrast(resolveColor(tokens, `--color-${fg}`), resolveColor(tokens, `--color-${bg}`))
      expect(ratio, `${fg} trên ${bg} chỉ ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    })

    it.each(UI_PAIRS)(`${themeName}: %s trên %s ≥ 3:1 (%s)`, (fg, bg) => {
      const ratio = contrast(resolveColor(tokens, `--color-${fg}`), resolveColor(tokens, `--color-${bg}`))
      expect(ratio, `${fg} trên ${bg} chỉ ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
    })
  }

  it('khung bị khoá khác hẳn nền màn chat ở giao diện tối (không lẫn vào nền)', () => {
    const dark = THEMES.dark
    expect(contrast(resolveColor(dark, '--color-locked'), resolveColor(dark, '--color-surface'))).toBeGreaterThan(1.4)
    expect(contrast(resolveColor(dark, '--color-field'), resolveColor(dark, '--color-surface'))).toBeGreaterThanOrEqual(3) // viền khung
  })

  it('công thức tương phản đúng với mốc WCAG: đen trên trắng 21:1, cùng màu 1:1', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrast([120, 40, 90], [120, 40, 90])).toBe(1)
  })
})
