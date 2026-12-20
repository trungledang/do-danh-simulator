import { join } from 'node:path'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import type { ChatLang, GameSettings } from '../shared/contract'
import { PLAYBOOK } from '../shared/playbook'
import { scenariosFor } from '../shared/scenarios'
import { parseSettings } from '../shared/settings'
import { fill, UI_LANG_NAMES, uiText, type UiLang } from '../src/i18n'
import { escapeRegExp, expectAppearance, expectNoHorizontalOverflow, mainColumnWidth, readSavedSettings, seedLocalState } from './helpers'

// v3.0 W5: ảnh chụp và bố cục. Chạy với LLM_MODE=mock (playwright.config.ts). Mock phòng tập: tin có "xin lỗi"/"sorry"
// là lời xin lỗi trọn vẹn ('[mock] Thôi được.', '[mock] Nói tiếp đi...'), "đồ điên" bị block ('[mock] Block.').
// Mock phân tích sau trận: mỗi tin một mục "[mock] ...". Mọi nhãn lấy từ từ điển src/i18n, không chép chữ.
//
// Ảnh lưu ở test-results/screenshots/<màn>-<rộng>x<cao>-<sáng|tối>-<vi|en>.png; CI tải lên thành artifact
// "screenshots" (docs/screenshots/README.md). Mỗi tổ hợp khung × giao diện × ngôn ngữ tách thành vài test nhỏ chạy
// song song, để cả ma trận vẫn vừa thời gian CI.

test.describe.configure({ mode: 'parallel' })
test.use({ reducedMotion: 'reduce' })

type Theme = 'light' | 'dark'
type Screen = 'picker' | 'practice-entry' | 'rehearsal' | 'autopsy' | 'email' | 'settings' | 'blocked'

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const
const THEMES: readonly Theme[] = ['light', 'dark']
const LANGS: readonly UiLang[] = ['vi', 'en']
const WIDE = 1280
const CHAT_MAX = 600 // RehearsalScreen kênh chat; ván chat cũ là 480
const EMAIL_MAX = 720 // RehearsalScreen kênh email
const REPLY_TIMEOUT = 15_000

/** Cài đặt chung cho ảnh chụp: không chuyển động, nhân vật trả lời nhanh. */
const BASE: Partial<GameSettings> = { motion: 'reduced', replyPace: 'fast' }

/** Tên nút kịch bản ở màn chọn: khớp cả bản tiếng Việt lẫn bản tiếng Anh của cùng một kịch bản. */
function scenarioButtonName(id: string): RegExp {
  const titles = (['vi', 'en'] as const).map((lang) => scenariosFor(lang).find((s) => s.id === id)?.title)
  if (titles.some((t) => t === undefined)) throw new Error(`thiếu kịch bản ${id}`)
  return new RegExp(titles.map((t) => escapeRegExp(t as string)).join('|'))
}

/** Tên nút của đúng một bản ngôn ngữ (khi phải chắc danh sách đang ở ngôn ngữ cuộc nhắn đó). */
function scenarioTitle(id: string, lang: ChatLang): string {
  const title = scenariosFor(lang).find((s) => s.id === id)?.title
  if (title === undefined) throw new Error(`thiếu kịch bản ${id} (${lang})`)
  return title
}

/** R3 (F76): độ khó, ngôn ngữ, kênh và ván cổ điển nằm trong nút "Tuỳ chọn". */
async function openOptions(page: Page, uiLang: UiLang) {
  await page.getByRole('button', { name: new RegExp(`^${uiText(uiLang).game.picker.options} `) }).click()
}

/**
 * W5 (F40): nút "Ngôn ngữ cuộc nhắn" ở màn kịch bản, mặc định theo ngôn ngữ giao diện. Ván chat 10 lượt chỉ có
 * tiếng Việt; kịch bản tiếng Anh mở phòng tập. Chờ danh sách của ngôn ngữ đó tải xong.
 */
async function pickChatLang(page: Page, uiLang: UiLang, chatLang: ChatLang) {
  const dict = uiText(uiLang)
  await openOptions(page, uiLang)
  const group = page.getByRole('group', { name: dict.game.picker.chatLang })
  await group.getByText(dict.practice.dossierLangs[chatLang], { exact: true }).click()
  await expect(group.getByRole('radio', { name: dict.practice.dossierLangs[chatLang], exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: scenarioTitle('me-diem-thap', chatLang) })).toBeVisible()
}

async function shoot(page: Page, info: TestInfo, screen: Screen, theme: Theme, lang: UiLang) {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
  const path = join(info.project.outputDir, 'screenshots', `${screen}-${width}x${height}-${theme}-${lang}.png`)
  await page.screenshot({ path, fullPage: false, animations: 'disabled', caret: 'hide' })
  // Bản JPEG nhỏ để soát bằng mắt khi không tải được artifact: CI in ra log (scripts/printPreviews.mjs).
  const preview = join(info.project.outputDir, 'previews', `${screen}-${width}x${height}-${theme}-${lang}.jpg`)
  await page.screenshot({ path: preview, type: 'jpeg', quality: 55, fullPage: false, animations: 'disabled', caret: 'hide' })
}

/** Ba điều mọi ảnh đều phải đúng: giao diện, ngôn ngữ, không tràn ngang. */
async function checkLayout(page: Page, theme: Theme, lang: UiLang) {
  await expectAppearance(page, theme, lang)
  await expectNoHorizontalOverflow(page)
}

async function expectColumnAtMost(page: Page, lang: UiLang, max: number) {
  const width = await mainColumnWidth(page.getByRole('list', { name: uiText(lang).common.conversation, exact: true }))
  const viewport = page.viewportSize()?.width ?? 0
  expect(width).toBeLessThanOrEqual(viewport)
  if (viewport === WIDE) expect(width).toBeLessThanOrEqual(max)
}

async function openPicker(page: Page, lang: UiLang) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: uiText(lang).game.picker.title })).toBeVisible()
  await expect(page.getByRole('button', { name: scenarioButtonName('me-diem-thap') })).toBeVisible() // danh sách đã tải
}

/** Phòng tập kênh chat qua "Thử áp dụng" thẻ chiêu đầu: ngôn ngữ cuộc nhắn theo ngôn ngữ giao diện (App.tryPlaybookCard). */
async function startCardRehearsal(page: Page, lang: UiLang) {
  const lab = uiText(lang).lab
  await page.getByRole('button', { name: new RegExp(escapeRegExp(lab.playbook.entryTitle), 'i') }).click()
  const sheet = page.getByRole('dialog', { name: lab.playbook.title })
  await sheet.getByRole('button', { name: fill(lab.playbook.tryItAria, { title: PLAYBOOK[0][lang].title }) }).click()
  await expect(page).toHaveURL(/\/practice\/session$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute('lang', lang) // ngôn ngữ cuộc nhắn
}

async function sendChat(page: Page, lang: UiLang, text: string) {
  const common = uiText(lang).common
  await page.getByRole('textbox', { name: common.yourMessage }).fill(text)
  await page.getByRole('button', { name: common.send, exact: true }).click()
}

/** Câu xin lỗi theo ngôn ngữ cuộc nhắn (mock bắt "xin lỗi" / "sorry"). */
const APOLOGY: Record<UiLang, string> = {
  vi: 'Anh xin lỗi em, anh quên kỷ niệm của mình',
  en: "I'm sorry I forgot our anniversary, that's on me",
}

/** Gửi một lượt rồi chờ chip lý do của nhân vật (chỉ hiện khi đã nhắn xong). */
async function oneRehearsalTurn(page: Page, lang: UiLang) {
  await sendChat(page, lang, APOLOGY[lang])
  await expect(page.getByRole('list', { name: uiText(lang).common.reasonsLabel }).first()).toBeVisible({ timeout: REPLY_TIMEOUT })
}

async function openAutopsy(page: Page, lang: UiLang) {
  const lab = uiText(lang).lab
  await page.getByRole('button', { name: lab.tools.open, exact: true }).click()
  await page.getByRole('dialog', { name: lab.tools.title }).getByRole('button', { name: new RegExp(`^${escapeRegExp(lab.tools.autopsy)}`) }).click()
  const sheet = page.getByRole('dialog', { name: lab.autopsy.title })
  await expect(sheet.getByRole('list', { name: lab.autopsy.title }).getByRole('article')).toHaveCount(1, { timeout: REPLY_TIMEOUT })
  await expect(sheet.getByRole('status', { name: lab.autopsy.loading })).toHaveCount(0)
}

async function openSettings(page: Page, lang: UiLang) {
  await page.getByRole('button', { name: uiText(lang).common.settings, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: uiText(lang).settings.title })
  await expect(dialog).toBeVisible()
  return dialog
}

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    for (const lang of LANGS) {
      const combo = `${viewport.width}×${viewport.height} ${theme === 'light' ? 'sáng' : 'tối'} ${lang.toUpperCase()}`

      test.describe(`Ca 25: chụp 390×844 và 1280×800 sáng/tối VI/EN · ${combo}`, () => {
        test.use({ viewport, colorScheme: theme })

        test('chọn giao diện và ngôn ngữ trong Cài đặt; màn chọn, lối vào phòng tập, cài đặt', async ({ page }, info) => {
          // Lần đầu chọn qua bảng Cài đặt như người thật; các test sau gieo sẵn đúng bản app vừa ghi.
          await seedLocalState(page, BASE)
          await openPicker(page, 'vi')
          let settings = await openSettings(page, 'vi')
          const vi = uiText('vi').settings
          await settings.getByRole('group', { name: vi.theme.label }).getByText(vi.theme.options[theme], { exact: true }).click()
          if (lang !== 'vi') {
            await settings.getByRole('group', { name: vi.uiLang.label }).getByText(UI_LANG_NAMES[lang], { exact: true }).click()
            settings = page.getByRole('dialog', { name: uiText(lang).settings.title })
          }
          await checkLayout(page, theme, lang)
          // Bản gieo sẵn (seedLocalState) phải đúng là thứ app ghi và đọc lại
          expect(await readSavedSettings(page)).toEqual(parseSettings({ ...BASE, theme, uiLang: lang }))
          const selected = settings.getByRole('group', { name: uiText(lang).settings.theme.label }).locator('input:checked + span')
          await selected.hover()
          await expect.poll(() => selected.evaluate((el) => {
            const style = el.ownerDocument.defaultView!.getComputedStyle(el)
            const lum = (rgb: string) => (rgb.match(/\d+/g) ?? []).slice(0, 3).reduce((sum, v, i) => {
              const n = Number(v) / 255
              return sum + [0.2126, 0.7152, 0.0722][i] * (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
            }, 0)
            const a = lum(style.color), b = lum(style.backgroundColor)
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
          })).toBeGreaterThanOrEqual(4.5)
          await shoot(page, info, 'settings', theme, lang)

          await settings.getByRole('button', { name: uiText(lang).settings.close }).click()
          await expect(settings).toBeHidden()
          await openPicker(page, lang) // tải lại trang: app đọc lại cài đặt từ máy, vẫn đúng giao diện và ngôn ngữ
          await checkLayout(page, theme, lang)
          await shoot(page, info, 'picker', theme, lang)

          const entry = page.getByRole('region', { name: uiText(lang).practiceUi.entry.title })
          // R3 (F76): mở ra là thấy ngay nhân vật để bấm, các nút chọn đang gập
          await expect(page.getByRole('button', { name: scenarioTitle('nguoi-yeu-ky-niem', lang) })).toBeInViewport({ ratio: 1 })
          await expect(page.getByRole('radio')).toHaveCount(0)
          await openOptions(page, lang)
          const chips = page.getByRole('radiogroup', { name: uiText(lang).game.picker.difficulty }).getByRole('radio')
          await expect(chips).toHaveCount(4)
          const options = page.locator('fieldset input[type=radio] + span')
          expect(await options.evaluateAll((items) => items.every((el) =>
            el.clientHeight >= 44 && el.clientWidth >= 44 && el.scrollWidth <= el.clientWidth
          ))).toBe(true)
          expect(new Set(await chips.evaluateAll((items) => items.map((el) => el.getBoundingClientRect().top))).size).toBe(1)
          await entry.scrollIntoViewIfNeeded()
          await expect(entry).toBeInViewport({ ratio: 1 })
          await checkLayout(page, theme, lang)
          await shoot(page, info, 'practice-entry', theme, lang)
        })

        test('phòng tập sau một lượt và phân tích sau trận', async ({ page }, info) => {
          await seedLocalState(page, { ...BASE, theme, uiLang: lang })
          await openPicker(page, lang)
          await startCardRehearsal(page, lang)
          await oneRehearsalTurn(page, lang)
          await checkLayout(page, theme, lang)
          await expectColumnAtMost(page, lang, CHAT_MAX)
          await shoot(page, info, 'rehearsal', theme, lang)

          await openAutopsy(page, lang)
          await checkLayout(page, theme, lang)
          await shoot(page, info, 'autopsy', theme, lang)
        })

        test('phòng tập viết thư sau một bức thư', async ({ page }, info) => {
          await seedLocalState(page, { ...BASE, theme, uiLang: lang })
          const dict = uiText(lang)
          await openPicker(page, lang)
          await pickChatLang(page, lang, 'vi') // giữ cuộc thư tiếng Việt như ảnh trước W5 (giao diện EN vẫn đổi)
          await page.getByRole('radio', { name: dict.practice.difficulties.medium, exact: true }).click()
          await page.getByRole('group', { name: dict.practiceUi.entry.channel }).getByText(dict.game.picker.email, { exact: true }).click()
          await page.getByRole('button', { name: scenarioButtonName('me-diem-thap') }).click()
          await expect(page).toHaveURL(/\/practice\/session$/)

          const subject = 'Em xin lỗi chuyện tối qua'
          const email = dict.rehearsal.email
          await page.getByLabel(email.subject, { exact: true }).fill(subject)
          await page.getByLabel(email.body, { exact: true }).fill('Em xin lỗi vì tối qua về muộn mà không báo.\n\nNhưng mà anh cũng có lỗi vì không nhắc em.')
          await page.getByRole('button', { name: email.send, exact: true }).click()
          await expect(page.getByRole('article', { name: new RegExp(`: Re: ${escapeRegExp(subject)}$`) })).toBeVisible({ timeout: REPLY_TIMEOUT })

          await checkLayout(page, theme, lang)
          await expectColumnAtMost(page, lang, EMAIL_MAX)
          await shoot(page, info, 'email', theme, lang)
        })

        test('ván chat bị block: khung nhập khoá', async ({ page }, info) => {
          // Nhịp tự nhiên: khung khoá đứng 2,5 giây trước màn kết quả (nhịp nhanh chỉ 1,2 giây), đủ để chụp.
          await seedLocalState(page, { ...BASE, replyPace: 'natural', theme, uiLang: lang })
          const dict = uiText(lang)
          await openPicker(page, lang)
          await pickChatLang(page, lang, 'vi') // ván chat 10 lượt chỉ có tiếng Việt (giao diện EN mặc định chọn English)
          await page.getByRole('checkbox', { name: dict.game.picker.classic }).check()
          await page.getByRole('button', { name: scenarioButtonName('nhom-truong-ganh-team') }).click()
          await expect(page).toHaveURL(/\/play\//)
          await sendChat(page, lang, 'đồ điên, làm quá')
          const blocked = page.getByRole('status').filter({ hasText: dict.chat.blocked })
          await expect(blocked).toBeVisible({ timeout: REPLY_TIMEOUT })

          // Khung khoá chỉ đứng một nhịp rồi sang màn kết quả: đo mọi thứ trong một lần evaluate, chụp ngay, kiểm sau.
          const layout = await page.evaluate((label) => {
            const { document, innerWidth } = globalThis as unknown as {
              innerWidth: number
              document: {
                documentElement: { scrollWidth: number; lang: string; dataset: Record<string, string | undefined> }
                querySelector(selector: string): { parentElement: { getBoundingClientRect(): { width: number } } | null } | null
              }
            }
            const root = document.documentElement
            const column = document.querySelector(`ol[aria-label="${label}"]`)?.parentElement?.getBoundingClientRect().width ?? -1
            return { scrollWidth: root.scrollWidth, innerWidth, theme: root.dataset.theme, lang: root.lang, column }
          }, dict.common.conversation)
          await shoot(page, info, 'blocked', theme, lang)
          await expect(page.getByRole('textbox', { name: dict.common.yourMessage })).toHaveCount(0) // khung khoá thay ô nhập

          expect(layout.theme).toBe(theme)
          expect(layout.lang).toBe(lang)
          expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth)
          expect(layout.column).toBeGreaterThan(0)
          expect(layout.column).toBeLessThanOrEqual(viewport.width === WIDE ? CHAT_MAX : viewport.width)
        })
      })
    }
  }
}

/** Chữ chỉ tiếng Việt mới có: nguyên âm có mũ, móc, đ và các dấu thanh. */
const VIETNAMESE_ONLY = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i

test('Ca 24: không tràn khung ở 360px (EN)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await seedLocalState(page, { ...BASE, theme: 'light', uiLang: 'en' })
  const dict = uiText('en')

  await openPicker(page, 'en')
  await checkLayout(page, 'light', 'en')

  const entry = page.getByRole('region', { name: dict.practiceUi.entry.title })
  await entry.scrollIntoViewIfNeeded()
  await expectNoHorizontalOverflow(page)

  const settings = await openSettings(page, 'en')
  await expectNoHorizontalOverflow(page)
  await settings.getByRole('button', { name: dict.settings.close }).click()
  await expect(settings).toBeHidden()

  // Kịch bản tiếng Anh chọn ngay ở màn kịch bản (W5, F40): "Conversation language" mặc định theo giao diện (English),
  // kênh tin nhắn mở phòng tập với chatLang en (h1 lang="en")
  await openOptions(page, 'en')
  const chatLang = page.getByRole('group', { name: dict.game.picker.chatLang })
  await expect(chatLang.getByRole('radio', { name: dict.practice.dossierLangs.en, exact: true })).toBeChecked()
  await chatLang.scrollIntoViewIfNeeded()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: scenarioTitle('me-diem-thap', 'en') }).click()
  await expect(page).toHaveURL(/\/practice\/session$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'en')
  await oneRehearsalTurn(page, 'en')
  await expectNoHorizontalOverflow(page)
  const chips = page.getByRole('list', { name: dict.common.reasonsLabel }).getByRole('listitem')
  expect(await chips.count()).toBeGreaterThan(0)
  for (const chip of await chips.allTextContents()) {
    expect(chip, `chip lý do có chữ tiếng Việt: ${chip}`).not.toMatch(VIETNAMESE_ONLY)
    expect(chip, `chip lý do có "dạ/ạ": ${chip}`).not.toMatch(/\bdạ\b|ạ/i)
  }

  await openAutopsy(page, 'en')
  await expectNoHorizontalOverflow(page)
})

test('Tin nhắn VI mở thẳng phòng tập, Quân sư điền nháp và cho rẽ nhánh', async ({ page }) => {
  await seedLocalState(page, BASE)
  await openPicker(page, 'vi')
  await page.getByRole('button', { name: scenarioTitle('me-diem-thap', 'vi') }).click()
  await expect(page).toHaveURL(/\/practice\/session$/)
  const hint = uiText('vi').game.hint
  await page.getByRole('button', { name: hint.ask }).click()
  await page.getByRole('button', { name: hint.use }).click()
  await expect(page.getByRole('textbox')).toHaveValue(/xin lỗi/)
  await oneRehearsalTurn(page, 'vi')
  await expect(page.getByRole('button', { name: /Thử câu khác/ })).toBeEnabled()
})
