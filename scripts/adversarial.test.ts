import { describe, expect, it } from 'vitest'
import { CASES, caseIdOf, type AdversarialCase } from '../adversarial/cases'
import { evaluate, readVitestJson, renderMarkdown, renderTable, type TestOutcome } from './adversarial'

// F68: cách `npm run adversarial` đếm bằng chứng và quyết định mã thoát (hàm thuần, không chạy Vitest con).

const pass = (id: number, n = 1): TestOutcome[] => Array.from({ length: n }, (_, i) => ({ title: `Ca ${String(id).padStart(2, '0')}: thử ${i}`, status: 'passed', file: 'f' }))
const allPassing = CASES.flatMap((c) => pass(c.id))

describe('npm run adversarial', () => {
  it('danh mục đủ 25 ca, id 1..25 không trùng, ca có e2e thì có tên test, ca "chỉ AI thật" có lớp live', () => {
    expect(CASES.map((c) => c.id)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
    for (const c of CASES) {
      if (c.e2eSpec) expect(c.e2eTest, `ca ${c.id}`).toBeTruthy()
      expect(c.layers.includes('e2e'), `ca ${c.id}`).toBe(!!c.e2eSpec)
      expect(c.layers.includes('live'), `ca ${c.id}`).toBe(!!c.liveOnly)
    }
  })

  it('mọi ca có test qua → dòng tổng kết đúng câu chữ, không vấn đề', () => {
    const e = evaluate(CASES, allPassing)
    expect(e.problems).toEqual([])
    expect(e.summary).toBe('Đối kháng: 25/25 ca có bằng chứng chạy được ở máy này (4 ca cần thêm e2e trên CI, 5 ca có phần chỉ AI thật mới chứng minh được)')
    expect(e.rows.find((r) => r.case.id === 21)!.status).toBe('✅ chạy được ở máy này · ⏳ e2e trên CI')
    expect(e.rows.find((r) => r.case.id === 6)!.status).toBe('✅ chạy được ở máy này · 🔑 cần AI thật')
    expect(renderTable(e).split('\n')).toHaveLength(27)
    expect(renderMarkdown(e, '2026-12-18T00:00:00Z')).toContain(e.summary)
  })

  it('một test hỏng → ca đó ❌, không tính vào X, có vấn đề (mã thoát 1)', () => {
    const outcomes = allPassing.map((t) => (caseIdOf(t.title) === 12 ? { ...t, status: 'failed' as const } : t))
    const e = evaluate(CASES, outcomes)
    expect(e.local).toBe(24)
    expect(e.rows.find((r) => r.case.id === 12)!.status).toBe('❌ hỏng')
    expect(e.problems).toEqual(['Ca 12 hỏng: Ca 12: thử 0'])
  })

  it('ca không có test nào: có spec e2e thì chỉ chờ CI; không có thì thiếu bằng chứng', () => {
    const e = evaluate(CASES, allPassing.filter((t) => ![25, 13].includes(caseIdOf(t.title)!)))
    expect(e.rows.find((r) => r.case.id === 25)!.verdict).toBe('e2e-only')
    expect(e.rows.find((r) => r.case.id === 13)!.verdict).toBe('missing')
    expect(e.problems).toEqual(['Ca 13 không có test nào chạy qua và không có spec e2e'])
    expect(e.local).toBe(23)
  })

  it('test sai tên ("ca 3:" thường, "Ca 7:" một chữ số, ca 26) bị báo, không lặng lẽ bỏ qua', () => {
    const odd: TestOutcome[] = ['ca 03: chữ thường', 'Ca 7: một chữ số', 'Ca 26: ngoài danh mục'].map((title) => ({ title, status: 'passed', file: 'x' }))
    const e = evaluate(CASES, [...allPassing, ...odd])
    expect(e.problems).toHaveLength(3)
  })

  it('danh mục thiếu một ca thì báo', () => {
    const fewer: AdversarialCase[] = CASES.filter((c) => c.id !== 9)
    expect(evaluate(fewer, allPassing.filter((t) => caseIdOf(t.title) !== 9)).problems).toContain('Danh mục thiếu ca 9')
  })

  it('đọc báo cáo JSON của Vitest; file không nạp được thành một test hỏng', () => {
    const outcomes = readVitestJson({
      testResults: [
        { name: 'a.test.ts', status: 'passed', assertionResults: [{ title: 'Ca 01: x', status: 'passed' }] },
        { name: 'b.test.ts', status: 'failed', message: 'SyntaxError', assertionResults: [] },
      ],
    })
    expect(outcomes).toEqual([
      { title: 'Ca 01: x', status: 'passed', file: 'a.test.ts' },
      { title: '(không nạp được file: SyntaxError)', status: 'failed', file: 'b.test.ts' },
    ])
    expect(evaluate(CASES, [...allPassing, ...outcomes]).problems.some((p) => p.includes('không nạp được'))).toBe(true)
  })
})
