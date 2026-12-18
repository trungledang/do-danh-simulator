import express, { Router, type Response } from 'express'
import type { ApiError, ChatLang, ImportResponse, ImportUnavailableError } from '../../shared/contract'
import type { VisionLlm } from '../ai/vision'
import { createAdmit, type AdmitDeps } from '../billing/admit'
import type { Llm } from '../llm'
import { parseChatLang } from '../validate'
import { importPrompt, messagesFromText, parsePastedChat, speakersFromBubbles, TEXT_SCHEMA, toImportResponse, VISION_SCHEMA } from './analysis'

// /api/import: nhập đoạn chat thật để tập (v3.0 W2, 7A, F50).
// Ảnh: kiểm bằng byte đầu file, không lưu, không log; mọi model đọc ảnh lỗi → 503 kèm fallback 'paste' để FE mở ô dán chữ.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
/** Body JSON của route ảnh: base64 của 5MB ≈ 6,7MB, chừa dư. Các route khác vẫn 50KB (app.ts). */
export const SCREENSHOT_BODY_LIMIT = '7mb'
export const SCREENSHOT_PATH = '/api/import/screenshot'
const TEXT_MIN = 10
const TEXT_MAX = 4000
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

const sendError = (res: Response, status: number, error: string) => {
  const body: ApiError = { error }
  res.status(status).json(body)
}

const unavailable = (res: Response, lang: ChatLang) => {
  const body: ImportUnavailableError = {
    error: lang === 'en' ? 'Could not read the image right now. Paste the chat as text instead.' : 'Chưa đọc được ảnh lúc này, dán chữ đoạn chat vào nhé',
    fallback: 'paste',
  }
  res.status(503).json(body)
}

/** Loại ảnh theo byte đầu file; không tin mimeType FE gửi. null = không phải PNG/JPEG/WebP. */
export function sniffImage(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export interface ImportDeps extends AdmitDeps {
  llm: Llm
  /** null = không có model đọc ảnh nào (thiếu key): luôn 503 để FE mở ô dán chữ */
  vision: VisionLlm | null
}

export function createImportRoutes(deps: ImportDeps): Router {
  const { llm, vision } = deps
  const { admit, refund } = createAdmit(deps)
  const router = Router()

  router.post('/screenshot', express.json({ limit: SCREENSHOT_BODY_LIMIT }), async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const lang = parseChatLang(body.chatLang)
    if (!lang.ok) return sendError(res, 400, lang.error)
    const b64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : ''
    if (!b64 || !BASE64.test(b64)) return sendError(res, 400, 'Ảnh không hợp lệ')
    const image = Buffer.from(b64, 'base64')
    if (image.length > MAX_IMAGE_BYTES) return sendError(res, 400, 'Ảnh lớn quá 5MB, cắt bớt rồi thử lại nhé')
    const mimeType = sniffImage(image)
    if (!mimeType) return sendError(res, 400, 'Chỉ nhận ảnh PNG, JPEG hoặc WebP')
    if (!vision) return unavailable(res, lang.value)
    if (!admit(req, res, 'vision', { fallback: 'paste' })) return

    let result: ImportResponse | null = null
    try {
      const { system, prompt } = importPrompt(lang.value, 'vision')
      const parse = (raw: string) => toImportResponse(raw, vision.isMock ? 'mock' : 'vision', lang.value, (r) => speakersFromBubbles(r.bubbles))
      const raw = await vision.readImage({
        system, prompt, image: { base64: b64, mimeType }, jsonSchema: VISION_SCHEMA,
        accepts: (output) => parse(output) !== null,
      })
      result = parse(raw)
    } catch {
      /* đã log mã lỗi trong chuỗi dự phòng; không log gì thêm về ảnh */
    }
    if (!result) {
      refund(req, 'vision') // đọc không được thì không trừ lượt ảnh
      return unavailable(res, lang.value)
    }
    res.json(result)
  })

  router.post('/text', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const lang = parseChatLang(body.chatLang)
    if (!lang.ok) return sendError(res, 400, lang.error)
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if ([...text].length < TEXT_MIN || [...text].length > TEXT_MAX) {
      return sendError(res, 400, `Đoạn chat cần từ ${TEXT_MIN} tới ${TEXT_MAX} ký tự`)
    }
    if (!admit(req, res)) return
    let result: ImportResponse | null = null
    try {
      const { system, prompt } = importPrompt(lang.value, 'text')
      const raw = await llm.generateJson({
        system,
        history: [],
        message: `${prompt}\n<<<CHAT\n${text.replace(/<{2,}|>{2,}/g, '')}\nCHAT>>>`,
        jsonSchema: TEXT_SCHEMA,
        temperature: 0.2,
      })
      result = toImportResponse(raw, 'text', lang.value, messagesFromText)
    } catch {
      /* AI lỗi: tách đoạn dán bằng luật bên dưới */
    }
    if (!result) {
      refund(req)
      result = parsePastedChat(text, lang.value)
      if (result.messages.length === 0) return sendError(res, 400, 'Chưa thấy tin nhắn nào trong đoạn dán')
    }
    res.json(result)
  })

  return router
}
