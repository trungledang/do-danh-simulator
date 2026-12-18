import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { normalizeRect, paintMasked, type LoadedImage, type MaskRect } from '../../lib/imageImport'
import { TEXT_BUTTON } from '../../lib/buttonStyles'
import { fill } from '../../i18n'
import { useDictionary } from '../../lib/uiLang'

interface Props {
  image: LoadedImage
  rects: MaskRect[]
  onChange: (rects: MaskRect[]) => void
}

/** Cạnh dài nhất của bản xem trước trên màn (chỉ để vẽ cho nhẹ, bản gửi đi vẽ lại từ ảnh gốc) */
const PREVIEW_SIDE = 1200
/** Kéo ngắn hơn chừng này điểm ảnh thì coi như bấm nhầm */
const MIN_RECT = 4

type Point = { x: number; y: number }

/** Che thông tin riêng trước khi gửi: kéo trên ảnh để phủ ô đen lên tên, ảnh đại diện, số điện thoại. */
export default function PrivacyMaskCanvas({ image, rects, onChange }: Props) {
  const dict = useDictionary()
  const t = dict.practiceUi.importer
  const ref = useRef<HTMLCanvasElement>(null)
  const [drag, setDrag] = useState<{ start: Point; end: Point } | null>(null)
  const scale = Math.min(1, PREVIEW_SIDE / Math.max(image.width, image.height, 1))

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const preview = drag ? [...rects, normalizeRect(drag.start, drag.end, image)] : rects
    paintMasked(ctx, image, preview, scale)
  }, [image, rects, drag, scale])

  /** Toạ độ trên ảnh gốc của điểm đang chạm */
  function toImage(e: PointerEvent<HTMLCanvasElement>): Point | null {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return null
    return { x: ((e.clientX - box.left) / box.width) * image.width, y: ((e.clientY - box.top) / box.height) * image.height }
  }

  function handleDown(e: PointerEvent<HTMLCanvasElement>) {
    const p = toImage(e)
    if (!p) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDrag({ start: p, end: p })
  }

  function handleMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drag) return
    const p = toImage(e)
    if (p) setDrag({ ...drag, end: p })
  }

  function handleUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!drag) return
    const end = toImage(e) ?? drag.end
    const rect = normalizeRect(drag.start, end, image)
    setDrag(null)
    if (rect.width >= MIN_RECT && rect.height >= MIN_RECT) onChange([...rects, rect])
  }

  return (
    <div className="flex flex-col gap-3">
      <canvas
        ref={ref}
        width={Math.round(image.width * scale)}
        height={Math.round(image.height * scale)}
        role="img"
        aria-label={fill(t.canvas, { count: rects.length })}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={() => setDrag(null)}
        className="mx-auto block max-h-[60dvh] max-w-full cursor-crosshair touch-none rounded-input bg-surface-high shadow-card"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-ink-muted" aria-live="polite">
          {rects.length === 0 ? t.noMasks : fill(t.masks, { count: rects.length })}
        </span>
        <div className="flex gap-1">
          <button type="button" onClick={() => onChange(rects.slice(0, -1))} disabled={rects.length === 0} className={TEXT_BUTTON}>
            {dict.common.undo}
          </button>
          <button type="button" onClick={() => onChange([])} disabled={rects.length === 0} className={TEXT_BUTTON}>
            {t.clearMasks}
          </button>
        </div>
      </div>
    </div>
  )
}
