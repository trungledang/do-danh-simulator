import type {
  ApiError,
  ChangePasswordRequest,
  CodeSentResponse,
  CurrentGameResponse,
  DeleteAccountRequest,
  GameHintRequest,
  GameTurnRequest,
  GameSettings,
  GoogleLoginRequest,
  HintRequest,
  HintResponse,
  LoginRequest,
  LoginResponse,
  Me,
  MeResponse,
  RegisterRequest,
  ResetPasswordRequest,
  Scenario,
  SettingsResponse,
  StartGameRequest,
  StartGameResponse,
  StatsResponse,
  TurnRequest,
  TurnResponse,
  UpdateProfileRequest,
  VerifyRequest,
} from '../../shared/contract'
import { ApiRequestError } from './apiError'

const DEFAULT_ERROR = 'Có lỗi xảy ra, thử lại nhé.'
const NETWORK_ERROR = 'Không kết nối được máy chủ, kiểm tra mạng rồi thử lại nhé.'

// Cookie phiên do trình duyệt tự gửi (cùng nguồn), FE không đọc và không lưu token.
async function request<T>(
  url: string,
  body?: unknown,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error(NETWORK_ERROR)
  }
  if (!res.ok) {
    let details: Partial<ApiError> = {}
    try {
      details = ((await res.json()) ?? {}) as Partial<ApiError>
    } catch {
      // body không phải JSON: dùng message mặc định
    }
    const hasMessage = typeof details.error === 'string' && details.error.trim() !== ''
    throw new ApiRequestError(res.status, hasMessage ? details.error! : DEFAULT_ERROR, details)
  }
  return (await res.json()) as T
}

export const getScenarios = () => request<Scenario[]>('/api/scenarios')
export const postTurn = (req: TurnRequest | GameTurnRequest) => request<TurnResponse>('/api/turn', req)
export const postHint = (req: HintRequest | GameHintRequest) => request<HintResponse>('/api/hint', req)

export const getMe = () => request<MeResponse>('/api/me')
export const register = (req: RegisterRequest) => request<CodeSentResponse>('/api/auth/register', req)
export const verifyEmail = (req: VerifyRequest) => request<{ user: Me }>('/api/auth/verify', req)
export const resendCode = (pendingId: string) => request<CodeSentResponse>('/api/auth/resend', { pendingId })
export const login = (req: LoginRequest) => request<LoginResponse>('/api/auth/login', req)
export const loginWithGoogle = (req: GoogleLoginRequest) => request<{ user: Me }>('/api/auth/google', req)
export const logout = () => request<{ ok: true }>('/api/auth/logout', {})
export const requestPasswordReset = (email: string) => request<CodeSentResponse>('/api/auth/forgot', { email })
export const resetPassword = (req: ResetPasswordRequest) => request<{ user: Me }>('/api/auth/reset', req)

export const startGame = (req: StartGameRequest) => request<StartGameResponse>('/api/games', req)
export const getCurrentGame = () => request<CurrentGameResponse>('/api/games/current')

export const getSettings = () => request<SettingsResponse>('/api/me/settings')
export const saveSettings = (settings: GameSettings) => request<SettingsResponse>('/api/me/settings', settings, 'PUT')
export const getStats = () => request<StatsResponse>('/api/me/stats')
export const updateProfile = (req: UpdateProfileRequest) => request<{ user: Me }>('/api/me', req, 'PATCH')
export const changePassword = (req: ChangePasswordRequest) => request<{ ok: true }>('/api/me/password', req)
export const deleteAccount = (req: DeleteAccountRequest) => request<{ ok: true }>('/api/me', req, 'DELETE')
