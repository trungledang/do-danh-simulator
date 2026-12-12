import { OAuth2Client } from 'google-auth-library'

export interface GoogleProfile {
  /** mã cố định của tài khoản Google; email thì đổi được nên không dùng để nhận người */
  sub: string
  email: string
  name: string
  /** Google bảo đảm người này đang sở hữu email (Gmail hoặc Google Workspace) */
  isEmailOwner: boolean
}

// Đi qua interface (giống Llm, Mailer) để test không gọi Google thật.
export interface GoogleVerifier {
  clientId: string
  /** null = token giả, hết hạn, hoặc cấp cho ứng dụng khác */
  verify(credential: string): Promise<GoogleProfile | null>
}

const MAX_CREDENTIAL_LENGTH = 5000
export const isCredential = (v: unknown): v is string =>
  typeof v === 'string' && v !== '' && v.length <= MAX_CREDENTIAL_LENGTH

interface GoogleClaims {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  hd?: string
}

// Email không thuộc Gmail/Workspace có thể đã đổi chủ từ lúc Google xác nhận, nên không tin được.
// https://developers.google.com/identity/gsi/web/reference/html-reference
export function toGoogleProfile(claims: GoogleClaims | undefined): GoogleProfile | null {
  if (!claims?.sub || !claims.email) return null
  const isGmail = claims.email.toLowerCase().endsWith('@gmail.com')
  return {
    sub: claims.sub,
    email: claims.email,
    name: claims.name ?? '',
    isEmailOwner: claims.email_verified === true && (isGmail || Boolean(claims.hd)),
  }
}

export function createGoogleVerifier(clientId: string): GoogleVerifier {
  const client = new OAuth2Client()
  return {
    clientId,
    async verify(credential) {
      try {
        // Kiểm tra chữ ký, hạn dùng, nơi cấp, và token có dành cho đúng game này không
        const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId })
        return toGoogleProfile(ticket.getPayload())
      } catch {
        console.error('[google] token không hợp lệ hoặc không tải được khoá của Google') // lỗi gốc có kèm email, không ghi ra
        return null
      }
    },
  }
}

export function createGoogleVerifierFromEnv(env: NodeJS.ProcessEnv = process.env): GoogleVerifier | null {
  return env.GOOGLE_CLIENT_ID ? createGoogleVerifier(env.GOOGLE_CLIENT_ID) : null
}
