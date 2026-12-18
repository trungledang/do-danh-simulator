// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { findVietnameseChrome } from './vietnameseChrome'

const box = (html: string) => {
  const div = document.createElement('div')
  div.innerHTML = html
  return div
}

describe('findVietnameseChrome (F67)', () => {
  it('bắt chữ tiếng Việt trong nút, aria-label, placeholder', () => {
    const found = findVietnameseChrome(
      box('<button>Quay lại</button><input placeholder="Nhắn gì đó" /><span aria-label="Đóng">×</span><p>Send</p>'),
    )
    expect(found).toEqual(['Quay lại', 'placeholder="Nhắn gì đó"', 'aria-label="Đóng"'])
  })

  it('bỏ qua vùng dữ liệu và phần gắn lang khác en', () => {
    const found = findVietnameseChrome(
      box('<p data-content>Hừ, về rồi đấy à</p><span lang="vi">Tiếng Việt</span><p lang="en">Back</p><button>Send</button>'),
    )
    expect(found).toEqual([])
  })

  it('chữ tiếng Anh thường không bị bắt nhầm', () => {
    expect(findVietnameseChrome(box('<p>Don’t worry, you’ve got this. Score: 40/100</p>'))).toEqual([])
  })
})
