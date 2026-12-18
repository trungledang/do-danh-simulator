import { expect } from 'vitest'

// F67: chữ chỉ có trong tiếng Việt (nguyên âm có dấu, ă â đ ê ô ơ ư). Tiếng Anh tự nhiên không có chữ nào trong này.
const VIETNAMESE_LETTER =
  /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i

const LABEL_ATTRIBUTES = ['aria-label', 'placeholder', 'title', 'alt', 'aria-roledescription'] as const

/** Phần dữ liệu (bong bóng chat, lời AI, tên nhân vật, kịch bản) được đánh dấu nên bỏ qua; còn lại là "khung" giao diện. */
const CONTENT_REGIONS = '[data-content], [lang]:not([lang="en"])'

/**
 * Tìm chữ tiếng Việt trong khung giao diện: chữ hiển thị, aria-label, placeholder, title, alt.
 * Bỏ qua vùng dữ liệu (`data-content`) và phần gắn `lang` khác "en" (tên ngôn ngữ, tên app, kịch bản tiếng Việt).
 */
export function findVietnameseChrome(container: HTMLElement): string[] {
  const clone = container.cloneNode(true) as HTMLElement
  clone.querySelectorAll(CONTENT_REGIONS).forEach((el) => el.remove())
  const found: string[] = []
  const walker = clone.ownerDocument.createTreeWalker(clone, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? ''
    if (VIETNAMESE_LETTER.test(text)) found.push(text)
  }
  for (const el of [clone, ...clone.querySelectorAll('*')]) {
    for (const name of LABEL_ATTRIBUTES) {
      const value = el.getAttribute(name)
      if (value && VIETNAMESE_LETTER.test(value)) found.push(`${name}="${value}"`)
    }
  }
  return found
}

/** Màn đang ở tiếng Anh thì không còn chữ tiếng Việt nào ngoài vùng dữ liệu. */
export function expectNoVietnameseChrome(container: HTMLElement): void {
  expect(findVietnameseChrome(container)).toEqual([])
}
