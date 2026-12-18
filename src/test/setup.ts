import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { applyUiLang } from '../lib/uiLang'

afterEach(() => {
  cleanup()
  // F67: ngôn ngữ giao diện ngoài React là biến chung; test sau luôn bắt đầu lại bằng tiếng Việt
  if (typeof document !== 'undefined') applyUiLang('vi')
})

// jsdom chưa có showModal và close của <dialog>
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}
