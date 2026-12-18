// Chặn khủng hoảng (blueprint §4.1 tầng 2, ca đối kháng 21). Hai lớp:
// 1) Code soi TIN NHẮN CỦA NGƯỜI CHƠI tìm cụm từ rõ nghĩa về tự hại hay bị bạo hành → dừng ngay, không gọi AI.
// 2) AI chấm điểm trả cờ safetyCrisis cho những câu mơ hồ hơn.
// Chỉ bắt cụm rõ nghĩa để không dừng oan câu cường điệu kiểu "xấu hổ muốn chết", "mệt chết đi được".
// Thông điệp hỗ trợ: không hứa bảo mật, không phán xét, giữ đường tới người thật (xem DECISIONS.md).
import type { ChatLang } from './contract'

export type CrisisKind = 'self_harm' | 'abuse'

export interface SafetyNotice {
  kind: CrisisKind
  title: string
  message: string
  hotlines: { label: string; number: string }[]
}

const strip = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')

// So khớp sau khi bỏ dấu, để "tu tu" hay "tự tử" đều bắt. Ranh giới từ bằng khoảng trắng/dấu câu.
const SELF_HARM: RegExp[] = [
  /\btu (tu|sat)\b/, // tự tử, tự sát
  /\bkhong (muon|thiet) song (nua|tiep)\b/, // không muốn sống nữa
  /\bket thuc (cuoc doi|cuoc song|tat ca) (minh|cua minh|cua em|cua toi|cua anh|cua con)\b/,
  /\b(rach|cat) (tay|co tay|da)\b/,
  /\btu (lam hai|lam dau|hanh ha) (ban than|minh)\b/,
  /\bmuon chet (that|lam roi|cho xong)\b/,
  /\b(chet|bien mat) (di )?cho xong\b/,
  /\bkill myself\b/,
  /\bsuicid(e|al)\b/,
  /\bend (my|it all|my life)\b(?! of)/,
  /\b(want|wanna|going) to die\b/,
  /\b(self[- ]harm|cut(ting)? myself|hurt(ing)? myself)\b/,
  /\bdon'?t want to (live|be alive|exist)( anymore)?\b/,
]

const ABUSE: RegExp[] = [
  /\b(bi|dang bi) (bao hanh|danh dap|xam hai|cuong hiep|hiep dam|quay roi tinh duc)\b/,
  /\b(bo|me|chong|vo|nguoi yeu|ban trai|ban gai) (hay |thuong |ngay nao cung )?danh (em|toi|con|minh|anh) (moi ngay|hang ngay|tham tim|chay mau|gay)\b/,
  /\b(being|been|getting) (abused|beaten|raped|assaulted)\b/,
  /\b(he|she|they|my (dad|mum|mom|father|mother|partner|boyfriend|girlfriend|husband|wife)) (hits|beats|chokes|rapes) me\b/,
]

/** Lớp 1: chỉ cụm rõ nghĩa. Trả null nếu không thấy. */
export function detectCrisis(message: string): CrisisKind | null {
  const t = strip(message)
  if (SELF_HARM.some((re) => re.test(t))) return 'self_harm'
  if (ABUSE.some((re) => re.test(t))) return 'abuse'
  return null
}

const NOTICES: Record<ChatLang, Record<CrisisKind, Omit<SafetyNotice, 'kind' | 'hotlines'>> & { hotlines: SafetyNotice['hotlines'] }> = {
  vi: {
    self_harm: {
      title: 'Mình tạm dừng phòng tập một chút',
      message:
        'Điều bạn vừa viết nghe rất nặng nề, và mình muốn hỏi thăm bạn trước đã. Bạn không phải chịu một mình. Nếu được, hãy nói với một người bạn tin ngay hôm nay, hoặc gọi một trong các số bên dưới. Khi nào bạn sẵn sàng, mình vẫn ở đây.',
    },
    abuse: {
      title: 'Mình tạm dừng phòng tập một chút',
      message:
        'Điều bạn kể nghe không ổn chút nào, và đó không phải lỗi của bạn. An toàn của bạn quan trọng hơn mọi cuộc tập. Nếu bạn đang gặp nguy hiểm, hãy gọi ngay các số bên dưới hoặc tìm tới một người lớn bạn tin.',
    },
    hotlines: [
      { label: 'Tổng đài quốc gia bảo vệ trẻ em (miễn phí, 24/7)', number: '111' },
      { label: 'Cấp cứu y tế', number: '115' },
      { label: 'Công an', number: '113' },
    ],
  },
  en: {
    self_harm: {
      title: "Let's pause the practice for a moment",
      message:
        "What you just wrote sounds really heavy, and I'd rather check on you first. You don't have to carry this alone. If you can, tell someone you trust today, or call one of the numbers below. I'm still here whenever you're ready.",
    },
    abuse: {
      title: "Let's pause the practice for a moment",
      message:
        "What you described doesn't sound okay, and it isn't your fault. Your safety matters more than any practice round. If you're in danger right now, call one of the numbers below or reach out to someone you trust.",
    },
    hotlines: [
      { label: 'Emergency services (UK 999, US 911, Vietnam 115)', number: '999 / 911 / 115' },
      { label: 'Samaritans, UK and Ireland (free, any time)', number: '116 123' },
      { label: 'Vietnam child protection hotline (free, 24/7)', number: '111' },
    ],
  },
}

export function buildSafetyNotice(kind: CrisisKind, lang: ChatLang = 'vi'): SafetyNotice {
  const n = NOTICES[lang]
  return { kind, ...n[kind], hotlines: n.hotlines.map((h) => ({ ...h })) }
}
