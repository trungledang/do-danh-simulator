// Kênh email (v3.0 W3, F56): các quy tắc tất định cho tiêu đề thư. Hàm thuần, dùng chung FE và BE.
// Tiêu đề rõ hay không do CODE quyết định (không hỏi AI): tiêu đề là một chuỗi ngắn, đo được, và nếu để AI
// chấm thì cùng một tiêu đề có thể lúc được lúc không.
import type { ChatLang } from './contract'

export type SubjectQuality = 'clear' | 'missing'

/** Độ dài tiêu đề (ký tự, sau khi trim) được coi là rõ ràng. */
export const SUBJECT_CLEAR_LENGTH = Object.freeze({ min: 4, max: 100 })

// Tiền tố trả lời/chuyển tiếp: "Re:", "RE:", "Fwd:", "FW:", "TL:" (trả lời), "Chuyển tiếp:".
const REPLY_PREFIX = /^(?:re|fwd?|tl|tr|chuyển tiếp)\s*:\s*/iu

// Tiêu đề trống nghĩa: chỉ chào hỏi hay chữ mặc định của trình soạn thư. So trên chữ thường, bỏ dấu câu ở hai đầu.
const GENERIC: Readonly<Record<ChatLang, readonly string[]>> = Object.freeze({
  vi: ['chào', 'xin chào', 'chào anh', 'chào chị', 'chào em', 'chào bạn', 'không có tiêu đề', 'không tiêu đề', 'tiêu đề', 'thư', 'gửi'],
  en: ['re', 'fwd', 'fw', 'hi', 'hello', 'hey', 'hi there', 'no subject', '(no subject)', 'subject', 'email', 'quick question', 'update'],
})

const normalize = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’.,!?…:;\-–—]+|[\s"'“”‘’.,!?…:;\-–—]+$/gu, '')

const stripPrefixes = (s: string) => {
  let out = s.trim()
  for (let i = 0; i < 5 && REPLY_PREFIX.test(out); i++) out = out.replace(REPLY_PREFIX, '').trim()
  return out
}

/**
 * 'clear' khi tiêu đề (đã trim) dài 4..100 ký tự, còn nội dung sau các tiền tố "Re:"/"Fwd:", và không chỉ là
 * câu chào hay chữ mặc định ("Hi", "Xin chào", "(no subject)"). Mọi thứ khác (kể cả không phải chuỗi) là 'missing'.
 * Kiểm danh sách của cả hai ngôn ngữ, vì người viết tiếng Việt vẫn hay đặt tiêu đề "Hello".
 */
export function classifySubject(subject: unknown, lang: ChatLang = 'vi'): SubjectQuality {
  if (typeof subject !== 'string') return 'missing'
  const trimmed = subject.trim()
  const length = [...trimmed].length
  if (length < SUBJECT_CLEAR_LENGTH.min || length > SUBJECT_CLEAR_LENGTH.max) return 'missing'
  const rest = normalize(stripPrefixes(trimmed))
  if (rest === '' || !/[\p{L}\p{N}]/u.test(rest)) return 'missing'
  const other: ChatLang = lang === 'vi' ? 'en' : 'vi'
  if (GENERIC[lang].includes(rest) || GENERIC[other].includes(rest)) return 'missing'
  return 'clear'
}

const DEFAULT_REPLY_TOPIC: Readonly<Record<ChatLang, string>> = Object.freeze({ vi: 'Thư của bạn', en: 'Your email' })

/** Tiêu đề thư trả lời của nhân vật: "Re: <tiêu đề người chơi>", không nhân đôi "Re:", cắt ≤ 120 ký tự. */
export function replySubjectFor(subject: unknown, lang: ChatLang = 'vi', maxLength = 120): string {
  const trimmed = typeof subject === 'string' ? subject.trim().replace(/\s+/g, ' ') : ''
  const topic = stripPrefixes(trimmed) || DEFAULT_REPLY_TOPIC[lang]
  const full = `Re: ${topic}`
  const chars = [...full]
  return chars.length <= maxLength ? full : chars.slice(0, maxLength - 1).join('').trimEnd() + '…'
}
