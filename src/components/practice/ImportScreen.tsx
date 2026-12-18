import { useEffect, useEffectEvent, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import type { ChatMessage, ImportResponse, RehearsalMode, RehearsalState } from '../../../shared/contract'
import { ApiRequestError, errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, SECONDARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { checkImageFile, exportMasked, loadImage, type LoadedImage, type MaskRect } from '../../lib/imageImport'
import { importScreenshot, importText } from '../../lib/rehearsalApi'
import CountedField from '../dossier/CountedField'
import ScreenHeader from '../ScreenHeader'
import ImportConfirmSheet from './ImportConfirmSheet'
import PrivacyMaskCanvas from './PrivacyMaskCanvas'

interface Props {
  isLoggedIn: boolean
  onBack: () => void
  onStarted: (state: RehearsalState, context: ChatMessage[]) => void
  onSessionExpired: () => void
  /** W4: cách tập chọn sẵn, lấy từ cài đặt "Cách tập mặc định" */
  defaultMode?: RehearsalMode
  /** nút ⚙️ ở góc phải (W4: tới Panic Clear trong 2 lần chạm) */
  settingsButton?: ReactNode
}

type Step = 'pick' | 'mask' | 'paste'

const TEXT_MIN = 10
const TEXT_MAX = 4000
const PRIVACY_LINE = 'Ảnh chỉ gửi qua AI để đọc ngữ cảnh, không lưu trên server của Dỗ Dành.'

/** 7A: nhập ảnh chụp đoạn chat (che thông tin riêng trước khi gửi) hoặc dán chữ, rồi xác nhận trước khi tập. */
export default function ImportScreen({ isLoggedIn, onBack, onStarted, onSessionExpired, defaultMode, settingsButton }: Props) {
  const fileId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>('pick')
  const [image, setImage] = useState<{ loaded: LoadedImage; type: string } | null>(null)
  const [rects, setRects] = useState<MaskRect[]>([])
  const [text, setText] = useState('')
  const [isFallback, setIsFallback] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ImportResponse | null>(null)

  async function openFile(file: File) {
    setError('')
    const problem = checkImageFile(file)
    if (problem) return setError(problem)
    try {
      const loaded = await loadImage(file)
      setImage({ loaded, type: file.type })
      setRects([])
      setStep('mask')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  function handlePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // chọn lại đúng file đó vẫn chạy
    if (file) void openFile(file)
  }

  // Dán ảnh (Ctrl+V / dán trên điện thoại) ở bước chọn hoặc che ảnh
  const handlePaste = useEffectEvent((e: ClipboardEvent) => {
    if (step === 'paste' || busy) return
    const file = [...(e.clipboardData?.items ?? [])].find((item) => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
    if (!file) return
    e.preventDefault()
    void openFile(file)
  })
  useEffect(() => {
    const listener = (e: ClipboardEvent) => handlePaste(e)
    window.addEventListener('paste', listener)
    return () => window.removeEventListener('paste', listener)
  }, [])

  async function sendImage() {
    if (!image || busy) return
    setError('')
    setBusy(true)
    try {
      const masked = exportMasked(image.loaded, rects, image.type) // chỉ bản đã che rời khỏi máy
      setResult(await importScreenshot(masked))
    } catch (err) {
      // 503: mọi model đọc ảnh đều lỗi; 429 kèm fallback: hết lượt đọc ảnh hôm nay. Cả hai mở ô dán chữ.
      if (hasStatus(err, 503) || (err instanceof ApiRequestError && err.fallback === 'paste')) {
        setIsFallback(true)
        setStep('paste')
      } else setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function sendText() {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      setResult(await importText({ text: text.trim() }))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const textLength = text.trim().length

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 px-4 py-4">
      <ScreenHeader title="Nhập đoạn chat thật" backLabel="Quay lại chọn kịch bản" onBack={onBack} action={settingsButton} />

      {step !== 'paste' && (
        <p className="rounded-card bg-surface-low px-4 py-3 text-sm text-ink">
          🔒 {PRIVACY_LINE}
        </p>
      )}

      {step === 'pick' && (
        <section aria-labelledby="pick-image" className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card">
          <h2 id="pick-image" className="text-xl font-bold text-ink">
            Chụp màn hình đoạn chat
          </h2>
          <p className="text-base text-ink-muted">Chọn ảnh hoặc dán ảnh vào đây. Bước sau bạn che tên, ảnh đại diện, số điện thoại trước khi gửi.</p>
          <input
            ref={fileRef}
            id={fileId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePick}
            className="sr-only"
            aria-label="Chọn ảnh chụp đoạn chat"
          />
          <button type="button" onClick={() => fileRef.current?.click()} className={PRIMARY_BUTTON}>
            Chọn ảnh
          </button>
          <p className="text-center text-sm text-ink-muted">PNG, JPEG hoặc WebP, tối đa 5MB</p>
        </section>
      )}

      {step === 'mask' && image && (
        <section aria-labelledby="mask-title" className="flex flex-col gap-3">
          <h2 id="mask-title" className="text-xl font-bold text-ink">
            Che thông tin riêng
          </h2>
          <p className="text-base text-ink-muted">Kéo trên ảnh để phủ ô đen lên tên, ảnh đại diện, số điện thoại. Chỉ bản đã che được gửi đi.</p>
          <PrivacyMaskCanvas image={image.loaded} rects={rects} onChange={setRects} />
          <button type="button" onClick={() => void sendImage()} disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'AI đang đọc ảnh…' : 'Gửi ảnh đã che'}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className={TEXT_BUTTON}>
            Chọn ảnh khác
          </button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePick} className="sr-only" aria-label="Chọn ảnh chụp đoạn chat khác" tabIndex={-1} />
        </section>
      )}

      {step === 'paste' && (
        <section aria-labelledby="paste-title" className="flex flex-col gap-3">
          <h2 id="paste-title" className="text-xl font-bold text-ink">
            Dán chữ đoạn chat
          </h2>
          {isFallback && (
            <p role="status" className="rounded-card bg-emotion-sulky-soft px-4 py-3 text-sm font-semibold text-emotion-sulky">
              Lúc này AI chưa đọc được ảnh. Bạn chép chữ trong đoạn chat rồi dán vào đây nhé.
            </p>
          )}
          <CountedField
            label="Đoạn chat"
            value={text}
            onChange={setText}
            maxLength={TEXT_MAX}
            isMultiline
            placeholder={'Lan: Sao giờ mới trả lời?\nMình: Xin lỗi, hôm nay mình bận quá\nLan: Lúc nào cũng bận.'}
            hint={'Mỗi tin một dòng, dạng "Tên: tin nhắn". Tin của bạn bắt đầu bằng "Mình:".'}
          />
          <button type="button" onClick={() => void sendText()} disabled={busy || textLength < TEXT_MIN} className={PRIMARY_BUTTON}>
            {busy ? 'AI đang đọc…' : 'Đọc đoạn chat'}
          </button>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
          ⚠️ {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          setError('')
          setStep(step === 'paste' ? 'pick' : 'paste')
        }}
        disabled={busy}
        className={SECONDARY_BUTTON}
      >
        {step === 'paste' ? 'Dùng ảnh chụp thay vì dán chữ' : 'Dán chữ đoạn chat thay vì ảnh'}
      </button>

      {result && (
        <ImportConfirmSheet
          result={result}
          isLoggedIn={isLoggedIn}
          onClose={() => setResult(null)}
          onStarted={onStarted}
          onSessionExpired={onSessionExpired}
          defaultMode={defaultMode}
        />
      )}
    </div>
  )
}
