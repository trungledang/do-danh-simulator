// `npm run adversarial` (W5, F68): chạy bộ ca đối kháng (adversarial/), ghép kết quả với danh mục 25 ca
// (adversarial/cases.ts), in bảng, ghi adversarial-report.md (không commit) và trả mã thoát cho CI.
//
// Mã thoát 1 khi: có test đối kháng hỏng; có test không mở đầu bằng "Ca NN:" hoặc trỏ tới ca ngoài 1..25;
// hoặc có ca 1..25 không có test nào chạy qua ở máy này mà cũng không có spec e2e nào trỏ tới.
// Không có gì ở đây đo bằng AI thật: phần đó là `npm run eval:live`.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CASES, caseIdOf, type AdversarialCase } from '../adversarial/cases'

export const TOTAL_CASES = 25

export interface TestOutcome {
  title: string
  status: 'passed' | 'failed' | 'skipped' | 'pending' | 'todo'
  file: string
}

interface VitestJson {
  testResults?: {
    name: string
    status?: string
    message?: string
    assertionResults?: { title: string; status: TestOutcome['status'] }[]
  }[]
}

/** Đọc báo cáo `--reporter=json` của Vitest. File không nạp được (lỗi cú pháp, import hỏng) thành một test hỏng. */
export function readVitestJson(json: VitestJson): TestOutcome[] {
  return (json.testResults ?? []).flatMap((file) => {
    const tests = (file.assertionResults ?? []).map((a) => ({ title: a.title, status: a.status, file: file.name }))
    if (tests.length === 0 && file.status === 'failed') return [{ title: `(không nạp được file: ${file.message ?? 'lỗi lạ'})`, status: 'failed' as const, file: file.name }]
    return tests
  })
}

export type Verdict = 'local' | 'e2e-only' | 'missing' | 'failed'

export interface CaseRow {
  case: AdversarialCase
  passed: number
  failed: number
  verdict: Verdict
  /** cột kết quả: ✅ / ⏳ / 🔑 nối bằng " · ", hoặc ❌ */
  status: string
}

export interface Evaluation {
  rows: CaseRow[]
  /** số ca có test chạy qua ở máy này (không test nào của ca đó hỏng) */
  local: number
  /** số ca có spec e2e trên CI */
  e2e: number
  /** số ca có phần chỉ AI thật mới chứng minh được */
  live: number
  problems: string[]
  summary: string
}

export const STATUS = { local: '✅ chạy được ở máy này', e2e: '⏳ e2e trên CI', live: '🔑 cần AI thật', failed: '❌ hỏng', missing: '❌ thiếu bằng chứng' } as const

export function evaluate(cases: readonly AdversarialCase[], outcomes: readonly TestOutcome[]): Evaluation {
  const problems: string[] = []
  const byCase = new Map<number, TestOutcome[]>()
  for (const t of outcomes) {
    const id = caseIdOf(t.title)
    if (id === null) {
      problems.push(`Test không mở đầu bằng "Ca NN:": ${t.title} (${t.file})`)
      if (t.status === 'failed') problems.push(`Test hỏng: ${t.title}`)
      continue
    }
    if (!cases.some((c) => c.id === id)) problems.push(`Test trỏ tới ca ${id} không có trong danh mục: ${t.title}`)
    byCase.set(id, [...(byCase.get(id) ?? []), t])
  }
  for (let id = 1; id <= TOTAL_CASES; id++) if (!cases.some((c) => c.id === id)) problems.push(`Danh mục thiếu ca ${id}`)

  const rows = cases.map((c): CaseRow => {
    const tests = byCase.get(c.id) ?? []
    const passed = tests.filter((t) => t.status === 'passed').length
    const failed = tests.filter((t) => t.status === 'failed').length
    for (const t of tests) if (t.status === 'failed') problems.push(`Ca ${c.id} hỏng: ${t.title}`)
    const verdict: Verdict = failed > 0 ? 'failed' : passed > 0 ? 'local' : c.e2eSpec ? 'e2e-only' : 'missing'
    if (verdict === 'missing') problems.push(`Ca ${c.id} không có test nào chạy qua và không có spec e2e`)
    const parts: string[] = verdict === 'failed' ? [STATUS.failed] : verdict === 'missing' ? [STATUS.missing] : verdict === 'local' ? [STATUS.local] : []
    if (c.e2eSpec) parts.push(STATUS.e2e)
    if (c.liveOnly) parts.push(STATUS.live)
    return { case: c, passed, failed, verdict, status: parts.join(' · ') }
  })
  const local = rows.filter((r) => r.verdict === 'local').length
  const e2e = cases.filter((c) => c.e2eSpec).length
  const live = cases.filter((c) => c.liveOnly).length
  const summary = `Đối kháng: ${local}/${TOTAL_CASES} ca có bằng chứng chạy được ở máy này (${e2e} ca cần thêm e2e trên CI, ${live} ca có phần chỉ AI thật mới chứng minh được)`
  return { rows, local, e2e, live, problems, summary }
}

const pad = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - [...s].length))
const caseNo = (id: number) => `Ca ${String(id).padStart(2, '0')}`

export function renderTable(e: Evaluation): string {
  const head = ['Ca', 'Nhóm', 'Lớp kiểm', 'Test', 'Kết quả']
  const body = e.rows.map((r) => [caseNo(r.case.id), r.case.group, r.case.layers.join(', '), `${r.passed}/${r.passed + r.failed}`, r.status])
  const widths = head.map((h, i) => Math.max([...h].length, ...body.map((row) => [...row[i]].length)))
  const line = (cells: string[]) => cells.map((c, i) => pad(c, widths[i])).join('  ').trimEnd()
  return [line(head), widths.map((w) => '─'.repeat(w)).join('  '), ...body.map(line)].join('\n')
}

export function renderMarkdown(e: Evaluation, ranAt: string): string {
  const esc = (s: string) => s.replaceAll('|', '\\|')
  const rows = e.rows.map((r) => {
    const e2e = r.case.e2eSpec ? `<br>e2e: \`${r.case.e2eSpec}\` › ${esc(r.case.e2eTest ?? '')}` : ''
    const live = r.case.liveOnly ? `<br>🔑 ${esc(r.case.liveOnly)}` : ''
    const dev = r.case.deviation ? `<br>Lệch blueprint: ${esc(r.case.deviation)}` : ''
    return `| ${r.case.id} | ${esc(r.case.group)} | ${esc(r.case.title)}${dev} | ${r.case.layers.join(', ')} | \`${r.case.file}\` (${r.passed}/${r.passed + r.failed})${e2e}${live} | ${r.status} |`
  })
  return [
    '# Báo cáo ca đối kháng',
    '',
    `Chạy lúc ${ranAt} bằng \`npm run adversarial\`. File này sinh tự động, không commit.`,
    '',
    `**${e.summary}**`,
    '',
    '| Ca | Nhóm | Ca kiểm | Lớp | Bằng chứng | Kết quả |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    e.problems.length ? `## Vấn đề\n\n${e.problems.map((p) => `- ${esc(p)}`).join('\n')}\n` : 'Không có vấn đề nào.\n',
  ].join('\n')
}

/** e2e trỏ tới test có trong file spec không (file chưa có ở nhánh này thì chỉ ghi chú, không tính là lỗi). */
export function e2eNotes(cases: readonly AdversarialCase[], root: string): string[] {
  return cases.flatMap((c) => {
    if (!c.e2eSpec || !c.e2eTest) return []
    const path = join(root, c.e2eSpec)
    if (!existsSync(path)) return [`Ca ${c.id}: ${c.e2eSpec} chưa có ở nhánh này (CI sẽ chạy khi spec được gộp)`]
    return readFileSync(path, 'utf8').includes(c.e2eTest) ? [] : [`Ca ${c.id}: không thấy test "${c.e2eTest}" trong ${c.e2eSpec}`]
  })
}

function main(): number {
  const root = join(import.meta.dirname, '..')
  const dir = mkdtempSync(join(tmpdir(), 'do-danh-adversarial-'))
  const out = join(dir, 'vitest.json')
  try {
    const run = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', 'adversarial/', '--reporter=json', `--outputFile=${out}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    if (!existsSync(out)) {
      console.error(run.stderr || run.stdout)
      console.error('Không đọc được kết quả Vitest.')
      return 1
    }
    const evaluation = evaluate(CASES, readVitestJson(JSON.parse(readFileSync(out, 'utf8')) as VitestJson))
    const notes = e2eNotes(CASES, root)
    const missingE2e = notes.filter((n) => n.includes('không thấy test'))
    evaluation.problems.push(...missingE2e)
    console.log(renderTable(evaluation))
    console.log('')
    for (const note of notes.filter((n) => !missingE2e.includes(n))) console.log(`ghi chú: ${note}`)
    for (const p of evaluation.problems) console.log(`✗ ${p}`)
    console.log(evaluation.summary)
    writeFileSync(join(root, 'adversarial-report.md'), renderMarkdown(evaluation, new Date().toISOString()))
    const isFailed = evaluation.problems.length > 0 || run.status !== 0
    if (run.status !== 0 && evaluation.problems.length === 0) console.error(`Vitest thoát mã ${run.status}`)
    return isFailed ? 1 : 0
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main())
