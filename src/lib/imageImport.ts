import type { ImportScreenshotRequest } from '../../shared/contract'

// Nhập ảnh chụp đoạn chat (v3.0 W2, 7A). Ảnh gốc không bao giờ rời máy: chỉ gửi bản đã che, vẽ lại trên canvas.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
type ImageMime = ImportScreenshotRequest['mimeType']
/** Cạnh dài nhất của ảnh gửi đi: đủ để đọc chữ, nhẹ hơn ảnh chụp màn hình gốc nhiều lần */
const MAX_EXPORT_SIDE = 2000

/** Vùng che trên ảnh, đo bằng điểm ảnh của ảnh gốc */
export interface MaskRect {
  x: number
  y: number
  width: number
  height: number
}

export interface LoadedImage {
  source: CanvasImageSource
  width: number
  height: number
}

/** Câu báo lỗi nếu file không dùng được, null nếu ổn. Kiểm ở máy trước khi đọc ảnh. */
export function checkImageFile(file: { type: string; size: number }): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) return 'Chỉ nhận ảnh PNG, JPEG hoặc WebP. Chụp màn hình rồi chọn lại nhé.'
  if (file.size > MAX_IMAGE_BYTES) return 'Ảnh lớn hơn 5MB. Cắt bớt phần thừa hoặc chụp riêng đoạn chat cần tập rồi chọn lại nhé.'
  return null
}

/** Đọc file ảnh thành nguồn vẽ canvas. */
export function loadImage(file: Blob): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Không mở được ảnh này, thử chụp lại hoặc chọn ảnh khác nhé.'))
    }
    img.src = url
  })
}

/** Số byte thật của chuỗi base64 */
export const base64Bytes = (base64: string) => Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)

/** Chuẩn hoá vùng kéo theo hướng bất kỳ thành hình chữ nhật nằm trong ảnh. */
export function normalizeRect(a: { x: number; y: number }, b: { x: number; y: number }, size: { width: number; height: number }): MaskRect {
  const clampX = (v: number) => Math.min(size.width, Math.max(0, v))
  const clampY = (v: number) => Math.min(size.height, Math.max(0, v))
  const x1 = clampX(Math.min(a.x, b.x))
  const y1 = clampY(Math.min(a.y, b.y))
  return { x: x1, y: y1, width: clampX(Math.max(a.x, b.x)) - x1, height: clampY(Math.max(a.y, b.y)) - y1 }
}

/** Vẽ ảnh và các ô đen lên một canvas. Dùng cho cả màn xem trước lẫn bản gửi đi. */
export function paintMasked(ctx: CanvasRenderingContext2D, image: LoadedImage, rects: readonly MaskRect[], scale = 1): void {
  ctx.drawImage(image.source, 0, 0, image.width * scale, image.height * scale)
  ctx.fillStyle = 'black'
  for (const r of rects) ctx.fillRect(r.x * scale, r.y * scale, r.width * scale, r.height * scale)
}

const mimeOf = (dataUrl: string): ImageMime | null => {
  const mime = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(dataUrl)?.[1]
  return (mime as ImageMime | undefined) ?? null
}

/**
 * Xuất bản ĐÃ CHE (không bao giờ là file gốc) thành base64 không kèm tiền tố "data:".
 * Ảnh lớn được thu nhỏ; quá 5MB thì đổi sang JPEG. mimeType lấy từ dữ liệu canvas trả về thật.
 */
export function exportMasked(
  image: LoadedImage,
  rects: readonly MaskRect[],
  preferredType: string,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): Pick<ImportScreenshotRequest, 'imageBase64' | 'mimeType'> {
  const scale = Math.min(1, MAX_EXPORT_SIDE / Math.max(image.width, image.height, 1))
  const canvas = createCanvas()
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt này chưa che ảnh được. Bạn dán chữ đoạn chat thay cho ảnh nhé.')
  paintMasked(ctx, image, rects, scale)

  const attempts: [string, number | undefined][] = [[preferredType === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92], ['image/jpeg', 0.8], ['image/jpeg', 0.6]]
  for (const [type, quality] of attempts) {
    const dataUrl = canvas.toDataURL(type, quality)
    const mimeType = mimeOf(dataUrl)
    if (!mimeType) continue
    const imageBase64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
    if (base64Bytes(imageBase64) <= MAX_IMAGE_BYTES) return { imageBase64, mimeType }
  }
  throw new Error('Ảnh sau khi che vẫn lớn hơn 5MB. Cắt bớt phần thừa rồi chọn lại nhé.')
}
