import { describe, expect, it, vi } from 'vitest'
import { base64Bytes, checkImageFile, exportMasked, MAX_IMAGE_BYTES, normalizeRect, type LoadedImage } from './imageImport'

function fakeCanvas(dataUrls: string[] = ['data:image/png;base64,TUFTS0VE']) {
  const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '' }
  const canvas = { width: 0, height: 0, getContext: vi.fn(() => ctx), toDataURL: vi.fn(() => dataUrls.shift() ?? 'data:,') }
  return { canvas, ctx, create: () => canvas as unknown as HTMLCanvasElement }
}

const image: LoadedImage = { source: {} as CanvasImageSource, width: 400, height: 800 }

describe('imageImport', () => {
  it('từ chối ảnh lớn hơn 5MB và loại file khác ngay trên máy', () => {
    expect(checkImageFile({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toMatch(/5MB/)
    expect(checkImageFile({ type: 'image/gif', size: 10 })).toMatch(/PNG, JPEG hoặc WebP/)
    expect(checkImageFile({ type: 'image/webp', size: MAX_IMAGE_BYTES })).toBeNull()
  })

  it('xuất bản đã che: vẽ ảnh rồi phủ ô đen đúng chỗ, trả base64 không có tiền tố', () => {
    const { ctx, create } = fakeCanvas()
    const out = exportMasked(image, [{ x: 10, y: 20, width: 100, height: 30 }], 'image/png', create)
    expect(out).toEqual({ imageBase64: 'TUFTS0VE', mimeType: 'image/png' })
    expect(ctx.drawImage).toHaveBeenCalledWith(image.source, 0, 0, 400, 800)
    expect(ctx.fillStyle).toBe('black')
    expect(ctx.fillRect).toHaveBeenCalledWith(10, 20, 100, 30)
  })

  it('ảnh rất lớn được thu nhỏ, ô che thu nhỏ theo', () => {
    const { canvas, ctx, create } = fakeCanvas()
    exportMasked({ ...image, width: 1000, height: 4000 }, [{ x: 100, y: 400, width: 200, height: 40 }], 'image/png', create)
    expect([canvas.width, canvas.height]).toEqual([500, 2000])
    expect(ctx.fillRect).toHaveBeenCalledWith(50, 200, 100, 20)
  })

  it('bản PNG quá 5MB thì đổi sang JPEG; mimeType theo dữ liệu thật canvas trả', () => {
    const huge = 'A'.repeat(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8)
    const { create } = fakeCanvas([`data:image/png;base64,${huge}`, 'data:image/jpeg;base64,SlBFRw=='])
    expect(exportMasked(image, [], 'image/webp', create)).toEqual({ imageBase64: 'SlBFRw==', mimeType: 'image/jpeg' })
  })

  it('vùng kéo ngược chiều hoặc ra ngoài ảnh vẫn thành hình chữ nhật trong ảnh', () => {
    expect(normalizeRect({ x: 50, y: 60 }, { x: -10, y: 10 }, { width: 400, height: 800 })).toEqual({ x: 0, y: 10, width: 50, height: 50 })
  })

  it('đếm đúng số byte của base64', () => {
    expect(base64Bytes('TUFTS0VE')).toBe(6)
    expect(base64Bytes('SlBFRw==')).toBe(4)
  })
})
