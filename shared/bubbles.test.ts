import { describe, expect, it } from 'vitest'
import type { Emotion } from './contract'
import {
  BUBBLE_LIMITS,
  BUBBLE_REACTIONS,
  bubbleDelayMs,
  bubblesToText,
  clampReplies,
  maxBubblesFor,
  mergeUserBurst,
  seenPauseMs,
  withDelays,
} from './bubbles'

const EMOTIONS: Emotion[] = ['furious', 'angry', 'sulky', 'softening', 'happy']
const cp = (s: string) => Array.from(s).length
const natural = (rand = 0.5) => ({ pace: 'natural' as const, reducedMotion: false, rand: () => rand })
const fast = (rand = 0.5) => ({ pace: 'fast' as const, reducedMotion: false, rand: () => rand })
const expectedNatural = (n: number) => Math.min(3500, Math.max(800, 600 + 35 * n))

// Kiểm tra mọi giới hạn cứng cho một kết quả.
function expectWithinLimits(out: ReturnType<typeof clampReplies>, emotion: Emotion) {
  expect(out.length).toBeLessThanOrEqual(BUBBLE_LIMITS.maxBubbles)
  expect(out.length).toBeLessThanOrEqual(maxBubblesFor(emotion))
  let total = 0
  for (const b of out) {
    expect(cp(b.text)).toBeLessThanOrEqual(BUBBLE_LIMITS.maxCharsPerBubble)
    expect(b.text !== '' || b.reaction !== undefined).toBe(true)
    if (b.reaction !== undefined) expect(BUBBLE_REACTIONS).toContain(b.reaction)
    total += cp(b.text)
  }
  expect(total).toBeLessThanOrEqual(BUBBLE_LIMITS.maxTotalChars)
}

const LONG_WORDS = 'Anh lúc nào cũng hứa rồi lại quên mất, em chẳng biết phải tin vào điều gì nữa đâu'
const s800 = Array.from({ length: 12 }, () => LONG_WORDS).join(' ')

describe('maxBubblesFor', () => {
  it.each([
    ['furious', 1],
    ['angry', 2],
    ['sulky', 3],
    ['softening', 4],
    ['happy', 4],
  ] as const)('%s cho tối đa %s bong bóng', (emotion, n) => {
    expect(maxBubblesFor(emotion)).toBe(n)
  })
})

describe('clampReplies: ca đối kháng 12 (AI trả quá nhiều hoặc quá dài)', () => {
  const six = Array.from({ length: 6 }, (_, i) => `Tin số ${i + 1}: ${LONG_WORDS}, thật đấy.`)

  it.each(EMOTIONS)('6 bong bóng dài với cảm xúc %s vẫn nằm trong giới hạn', (emotion) => {
    const out = clampReplies(six, emotion)
    expect(out.length).toBeGreaterThan(0)
    expectWithinLimits(out, emotion)
  })

  it.each(EMOTIONS)('một bong bóng 800 ký tự với cảm xúc %s vẫn nằm trong giới hạn', (emotion) => {
    expect(cp(s800)).toBeGreaterThan(800)
    const out = clampReplies([s800], emotion)
    expect(out.length).toBeGreaterThan(0)
    expectWithinLimits(out, emotion)
  })

  it('một chuỗi 800 ký tự (không bọc mảng) cũng bị kẹp', () => {
    expectWithinLimits(clampReplies(s800, 'happy'), 'happy')
  })
})

describe('clampReplies: số bong bóng theo cảm xúc', () => {
  const five = ['Ừ.', 'Biết rồi.', 'Thôi được.', 'Lần sau nhớ đấy.', 'Mai đi ăn nhé.']
  it('furious chỉ còn 1 bong bóng, giữ bong bóng đầu', () => {
    expect(clampReplies(five, 'furious')).toEqual([{ text: 'Ừ.' }])
  })
  it('angry tối đa 2', () => expect(clampReplies(five, 'angry')).toHaveLength(2))
  it('sulky tối đa 3', () => expect(clampReplies(five, 'sulky')).toHaveLength(3))
  it('softening được tới 4', () => expect(clampReplies(five, 'softening')).toHaveLength(4))
  it('ít bong bóng hơn giới hạn thì giữ nguyên', () => {
    expect(clampReplies(['Ừ.', 'Ăn chưa?'], 'happy')).toEqual([{ text: 'Ừ.' }, { text: 'Ăn chưa?' }])
  })
})

describe('clampReplies: trùng lặp, rỗng, tách câu', () => {
  it('bỏ trùng và gần trùng ("Ừ." và "ừ"), bỏ chuỗi rỗng, cắt khoảng trắng', () => {
    expect(clampReplies(['  Ừ.  ', 'ừ', '', '   ', 'Ừ!!', 'Biết rồi'], 'happy')).toEqual([{ text: 'Ừ.' }, { text: 'Biết rồi' }])
  })

  it('giữ dấu tiếng Việt khi so trùng: "má" khác "mà"', () => {
    expect(clampReplies(['má', 'mà'], 'happy')).toHaveLength(2)
  })

  const s1 = 'Em đã chờ anh suốt cả buổi tối hôm qua ở quán cà phê quen, điện thoại thì không ai nghe máy.'
  const s2 = 'Anh có biết cảm giác ngồi một mình nhìn mọi người đi qua nó tủi thân đến thế nào không?'
  const s3 = 'Thôi, lần này em bỏ qua, nhưng anh nhớ lấy đấy!'
  const threeSentences = `${s1} ${s2} ${s3}`

  it('một chuỗi dài 3 câu được tách thành 3 bong bóng khi cảm xúc cho phép', () => {
    expect(cp(threeSentences)).toBeGreaterThan(BUBBLE_LIMITS.maxCharsPerBubble)
    expect(clampReplies(threeSentences, 'softening')).toEqual([{ text: s1 }, { text: s2 }, { text: s3 }])
  })

  it('cảm xúc chỉ cho 2 bong bóng thì gộp các câu ngắn liền kề nếu còn vừa', () => {
    const out = clampReplies([threeSentences], 'angry')
    expect(out.length).toBeLessThanOrEqual(2)
    expectWithinLimits(out, 'angry')
    expect(out[0].text.startsWith('Em đã chờ')).toBe(true)
  })

  it('tách tại xuống dòng', () => {
    const text = `${'Dòng một khá dài để vượt giới hạn '.repeat(4)}\n${'Dòng hai cũng dài không kém gì dòng một '.repeat(3)}`
    const out = clampReplies(text, 'happy')
    expect(out.length).toBe(2)
    expectWithinLimits(out, 'happy')
  })

  it('chuỗi ngắn nhiều câu thì không tách', () => {
    expect(clampReplies('Ừ. Biết rồi.', 'happy')).toEqual([{ text: 'Ừ. Biết rồi.' }])
  })
})

describe('clampReplies: phản ứng emoji', () => {
  it('bong bóng chỉ có "👍" thành { text: "", reaction: "👍" }', () => {
    expect(clampReplies(['👍'], 'furious')).toEqual([{ text: '', reaction: '👍' }])
  })
  it('emoji phản ứng kèm biến thể màu da vẫn nhận ra', () => {
    expect(clampReplies(['👍🏽'], 'angry')).toEqual([{ text: '', reaction: '👍' }])
  })
  it('trường reaction lạ bị bỏ, giữ chữ', () => {
    expect(clampReplies([{ text: 'Ừ.', reaction: '❤️' }], 'sulky')).toEqual([{ text: 'Ừ.' }])
  })
  it('reaction lạ và không có chữ thì bỏ cả bong bóng', () => {
    expect(clampReplies([{ text: '', reaction: '🔥' }, 'Ừ.'], 'sulky')).toEqual([{ text: 'Ừ.' }])
  })
  it('bong bóng có chữ giữ trường reaction hợp lệ', () => {
    expect(clampReplies([{ text: 'Vui chưa', reaction: '😂' }], 'happy')).toEqual([{ text: 'Vui chưa', reaction: '😂' }])
  })
  it('phần tử chỉ có reaction hợp lệ thành bong bóng phản ứng', () => {
    expect(clampReplies([{ reaction: '🙂' }, 'Thôi được.'], 'happy')).toEqual([
      { text: '', reaction: '🙂' },
      { text: 'Thôi được.' },
    ])
  })
  it('emoji không phải phản ứng (❤️) được giữ như chữ', () => {
    expect(clampReplies(['❤️'], 'happy')).toEqual([{ text: '❤️' }])
  })
  it('hai phản ứng giống nhau liền nhau chỉ giữ một', () => {
    expect(clampReplies(['👍', '👍', 'Ừ'], 'happy')).toEqual([{ text: '', reaction: '👍' }, { text: 'Ừ' }])
  })
})

describe('clampReplies: đầu vào rác', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['số', 42],
    ['boolean', true],
    ['object không có text', { foo: 'bar' }],
    ['object có text không phải chuỗi', { text: 123 }],
    ['mảng lồng nhau', [['Ừ.'], [['biết rồi']]]],
    ['mảng rỗng', []],
    ['mảng toàn rác', [null, 1, {}, '', '   ']],
    ['chuỗi rỗng', '   '],
  ])('%s → [] và không throw', (_name, raw) => {
    expect(() => clampReplies(raw, 'angry')).not.toThrow()
    expect(clampReplies(raw, 'angry')).toEqual([])
  })

  it('một chuỗi thường vẫn chạy', () => {
    expect(clampReplies('  Thôi được rồi.  ', 'angry')).toEqual([{ text: 'Thôi được rồi.' }])
  })

  it('lẫn rác và chữ thì giữ phần dùng được', () => {
    expect(clampReplies([null, 5, 'Ừ.', ['x'], { text: 'Rồi sao?' }], 'happy')).toEqual([{ text: 'Ừ.' }, { text: 'Rồi sao?' }])
  })
})

describe('clampReplies: cắt tại ranh giới từ', () => {
  const words = 'Nhưng mà anh có biết là em đã buồn đến mức không muốn nói chuyện với ai suốt cả ngày hôm nay không hả người ơi'
  const long = `${words} ${words}`

  it('không bao giờ cắt giữa một từ, thêm "…" khi cắt giữa câu', () => {
    const [b] = clampReplies([long], 'furious')
    expect(cp(b.text)).toBeLessThanOrEqual(180)
    expect(b.text.endsWith('…')).toBe(true)
    const body = b.text.slice(0, -1)
    expect(long.startsWith(body)).toBe(true)
    // Ký tự ngay sau phần giữ lại phải là khoảng trắng (tức là cắt đúng chỗ hết từ).
    expect(long.slice(body.length, body.length + 1)).toBe(' ')
    const allWords = new Set(long.split(' '))
    for (const w of body.split(' ')) expect(allWords.has(w)).toBe(true)
  })

  it('giữ nguyên dấu tiếng Việt, đếm theo code point (chuỗi dựng sẵn và tổ hợp đều ra NFC)', () => {
    const vn = 'Ừ thì được rồi, đừng nghĩ ngợi nhiều nữa nhé, tối nay mình gặp nhau ở chỗ cũ nhé anh.'
    const decomposed = vn.normalize('NFD')
    expect(clampReplies([decomposed], 'happy')).toEqual([{ text: vn }])
  })

  it('180 code point có dấu và emoji: đúng giới hạn thì giữ nguyên, emoji tính là 1', () => {
    const exact = `${'ữ'.repeat(89)} ${'😂'.repeat(90)}`
    expect(cp(exact)).toBe(180)
    expect(exact.length).toBeGreaterThan(180)
    expect(clampReplies([exact], 'happy')).toEqual([{ text: exact }])
  })

  it('vượt 1 code point thì cắt tại khoảng trắng, không tách đôi emoji', () => {
    const over = `${'ữ'.repeat(89)} ${'😂'.repeat(91)}`
    const [b] = clampReplies([over], 'happy')
    expect(b.text).toBe(`${'ữ'.repeat(89)}…`)
    expect(b.text).not.toMatch(/[\uD800-\uDBFF]$/)
  })

  it('cắt ở dấu kết câu thì không thêm "…"', () => {
    const first = 'Em giận anh lắm rồi đấy, anh có biết không, cả tuần nay anh chẳng hỏi han em được một câu nào cho tử tế cả!'
    const text = `${first} ${'Lần sau mà còn như vậy nữa thì em không bao giờ nói chuyện với anh nữa luôn đâu nhé'.repeat(2)}`
    const [b] = clampReplies([text], 'furious')
    expect(b.text).toBe(first)
  })
})

describe('bubbleDelayMs', () => {
  it.each([0, 1, 5, 20, 40, 80, 200])('nhịp tự nhiên, rand 0.5, %s ký tự → đúng clamp(600+35n, 800, 3500)', (n) => {
    expect(bubbleDelayMs('a'.repeat(n) || 'a', natural(0.5))).toBe(expectedNatural(Math.max(n, 1)))
  })

  it.each([0, 0.999])('rand %s vẫn nằm trong ±20%%', (r) => {
    for (const n of [1, 10, 30, 60, 100, 180]) {
      const base = expectedNatural(n)
      const d = bubbleDelayMs('x'.repeat(n), natural(r))
      expect(d).toBeGreaterThanOrEqual(Math.floor(base * 0.8))
      expect(d).toBeLessThanOrEqual(Math.ceil(base * 1.2))
    }
  })

  it('rand trả giá trị bậy (NaN, âm, >1) vẫn không vượt ±20%', () => {
    const base = expectedNatural(10)
    for (const r of [Number.NaN, -5, 7]) {
      const d = bubbleDelayMs('x'.repeat(10), natural(r))
      expect(d).toBeGreaterThanOrEqual(base * 0.8)
      expect(d).toBeLessThanOrEqual(base * 1.2)
    }
  })

  it('đếm theo code point: tiếng Việt có dấu và emoji', () => {
    expect(bubbleDelayMs('😂😂', natural())).toBe(expectedNatural(2))
    expect(bubbleDelayMs('ừ'.repeat(40), natural())).toBe(expectedNatural(40))
  })

  it('nhịp nhanh luôn ngắn hơn tự nhiên, tối thiểu 300', () => {
    for (const r of [0, 0.5, 0.999]) {
      for (const n of [1, 20, 100, 180]) {
        const f = bubbleDelayMs('x'.repeat(n), fast(r))
        expect(f).toBeLessThan(bubbleDelayMs('x'.repeat(n), natural(r)))
        expect(f).toBeGreaterThanOrEqual(300)
      }
    }
    expect(bubbleDelayMs('x'.repeat(100), fast(0.5))).toBe(Math.round(expectedNatural(100) * 0.4))
  })

  it('giảm chuyển động → 0', () => {
    expect(bubbleDelayMs('Ừ.', { pace: 'natural', reducedMotion: true, rand: () => 0.9 })).toBe(0)
    expect(bubbleDelayMs('Ừ.', { pace: 'fast', reducedMotion: true, rand: () => 0.9 })).toBe(0)
  })

  it('bong bóng chỉ có phản ứng tính như 4 ký tự', () => {
    expect(bubbleDelayMs('', natural())).toBe(expectedNatural(4))
    expect(bubbleDelayMs('', natural())).toBe(bubbleDelayMs('abcd', natural()))
  })
})

describe('withDelays', () => {
  it('gắn độ trễ cho từng bong bóng, giữ phản ứng', () => {
    const out = withDelays([{ text: 'Ừ.' }, { text: '', reaction: '👍' }], natural())
    expect(out).toEqual([
      { text: 'Ừ.', delayMs: expectedNatural(2) },
      { text: '', delayMs: expectedNatural(4), reaction: '👍' },
    ])
  })
  it('tất định khi tiêm rand cố định', () => {
    const bubbles = clampReplies(['Ừ.', 'Biết rồi.', 'Lần sau nhớ đấy.'], 'happy')
    let i = 0
    const seq = [0.1, 0.7, 0.3]
    const run = () => withDelays(bubbles, { pace: 'natural', reducedMotion: false, rand: () => seq[i++ % 3] })
    const a = run()
    i = 0
    expect(run()).toEqual(a)
  })
  it('mảng rỗng → mảng rỗng', () => expect(withDelays([], natural())).toEqual([]))
})

describe('seenPauseMs', () => {
  it('điểm < 20, nhịp tự nhiên → 1500–2500 ms theo rand', () => {
    expect(seenPauseMs(10, natural(0))).toBe(1500)
    expect(seenPauseMs(19, natural(0.5))).toBe(2000)
    const hi = seenPauseMs(0, natural(0.999))
    expect(hi).toBeGreaterThanOrEqual(1500)
    expect(hi).toBeLessThanOrEqual(2500)
  })
  it.each([20, 45, 99])('điểm %s → 0', (score) => expect(seenPauseMs(score, natural())).toBe(0))
  it('nhịp nhanh → 0', () => expect(seenPauseMs(5, fast())).toBe(0))
  it('giảm chuyển động → 0', () => expect(seenPauseMs(5, { pace: 'natural', reducedMotion: true, rand: () => 0.5 })).toBe(0))
  it('điểm NaN → 0', () => expect(seenPauseMs(Number.NaN, natural())).toBe(0))
})

describe('bubblesToText', () => {
  it('nối bằng "\\n", bong bóng phản ứng hiện emoji', () => {
    expect(bubblesToText([{ text: 'Ừ.' }, { text: '', reaction: '👍' }, { text: 'Biết rồi', reaction: '🙂' }])).toBe('Ừ.\n👍\nBiết rồi')
  })
  it('rỗng → chuỗi rỗng', () => expect(bubblesToText([])).toBe(''))
})

describe('mergeUserBurst', () => {
  it('gộp các tin trong cửa sổ, tách khi vượt cửa sổ', () => {
    const out = mergeUserBurst([
      { text: 'em ơi', sentAt: 0 },
      { text: 'anh xin lỗi', sentAt: 1000 },
      { text: 'thật mà', sentAt: 3400 },
      { text: 'tối nay anh qua nhé', sentAt: 6000 },
    ])
    expect(out).toEqual(['em ơi\nanh xin lỗi\nthật mà', 'tối nay anh qua nhé'])
  })
  it('đúng bằng cửa sổ thì vẫn gộp', () => {
    expect(mergeUserBurst([{ text: 'a', sentAt: 0 }, { text: 'b', sentAt: 2500 }])).toEqual(['a\nb'])
  })
  it('cửa sổ tuỳ chỉnh', () => {
    expect(mergeUserBurst([{ text: 'a', sentAt: 0 }, { text: 'b', sentAt: 1500 }], 1000)).toEqual(['a', 'b'])
  })
  it('đầu vào rỗng → []', () => expect(mergeUserBurst([])).toEqual([]))
  it('bỏ tin rỗng hoặc toàn khoảng trắng', () => {
    expect(mergeUserBurst([{ text: '  ', sentAt: 0 }, { text: ' xin lỗi ', sentAt: 100 }])).toEqual(['xin lỗi'])
  })
})

describe('clampReplies: kiểm thử kiểu thuộc tính với 200 đầu vào ngẫu nhiên', () => {
  // LCG tí hon (hằng số Numerical Recipes) để kết quả lặp lại được.
  function createLcg(seed: number) {
    let state = seed >>> 0
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 2 ** 32
    }
  }
  const rand = createLcg(20261218)
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]
  const PARTS = ['Ừ', 'thôi', 'được rồi', 'anh', 'em', 'giận', 'lắm', '😂', '👍', '🙂', '❤️', 'đấy', '.', '!', '?', '…', '\n', 'nhé', 'ữ'.repeat(30), 'x'.repeat(250), '', '   ']
  const randomText = () => {
    const n = Math.floor(rand() * 120)
    let s = ''
    for (let i = 0; i < n; i++) s += pick(PARTS) + (rand() < 0.7 ? ' ' : '')
    return s
  }
  const randomItem = (): unknown => {
    const r = rand()
    if (r < 0.5) return randomText()
    if (r < 0.75) return { text: randomText(), reaction: pick([...BUBBLE_REACTIONS, '🔥', 1, undefined]) }
    if (r < 0.85) return pick(['👍', '🙂', '😂', '👍🏻'])
    return pick([null, 3, {}, [randomText()], { text: 9 }])
  }
  const randomInput = (): unknown => {
    const r = rand()
    if (r < 0.15) return randomText()
    if (r < 0.2) return pick([null, undefined, 0, {}, []])
    return Array.from({ length: Math.floor(rand() * 10) }, randomItem)
  }

  it('không bao giờ vượt giới hạn và không throw', () => {
    for (let i = 0; i < 200; i++) {
      const raw = randomInput()
      const emotion = pick(EMOTIONS)
      const out = clampReplies(raw, emotion)
      expectWithinLimits(out, emotion)
      for (const d of withDelays(out, { pace: pick(['natural', 'fast'] as const), reducedMotion: rand() < 0.2, rand })) {
        expect(d.delayMs).toBeGreaterThanOrEqual(0)
        expect(d.delayMs).toBeLessThanOrEqual(Math.ceil(3500 * 1.2))
      }
    }
  })
})
