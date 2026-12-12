// Nạp thư viện nút đăng nhập của Google, chỉ khi người chơi mở màn đăng nhập.
// Tài liệu: https://developers.google.com/identity/gsi/web/reference/js-reference
const SCRIPT_URL = 'https://accounts.google.com/gsi/client'

interface GoogleIdentity {
  initialize(config: { client_id: string; callback: (response: { credential: string }) => void }): void
  renderButton(
    parent: HTMLElement,
    options: {
      type: 'standard'
      theme: 'outline'
      size: 'large'
      shape: 'pill'
      text: 'signin_with'
      locale: string
      width: number
    },
  ): void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } }
  }
}

let loading: Promise<GoogleIdentity> | null = null

export function loadGoogleIdentity(): Promise<GoogleIdentity> {
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error('Thiếu thư viện Google')))
    script.onerror = () => reject(new Error('Không tải được thư viện Google'))
    document.head.append(script)
  }).catch((err: unknown) => {
    loading = null // lần sau mở lại thì thử tải lại
    throw err
  })
  return loading
}
