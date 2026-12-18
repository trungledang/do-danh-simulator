// Địa chỉ của từng màn. Hàm thuần; việc đổi địa chỉ dùng History API có sẵn, không thêm thư viện router.
export type AuthMode = 'login' | 'register' | 'forgot'

export type Route =
  | { name: 'welcome' | 'pick' | 'profile' | 'verify' | 'result' }
  | { name: 'auth'; mode: AuthMode }
  | { name: 'chat'; scenarioId: string }
  // v3.0 W2: phòng tập với người thật. Phiên có lưu có id trong địa chỉ để tải lại được; phiên không lưu thì không.
  | { name: 'quick' | 'import' | 'people' }
  | { name: 'rehearsal'; sessionId?: string }
  // v3.0 W3: kiểm tra tin nháp trước khi gửi thật
  | { name: 'presend' }
  // v3.0 W4: sổ tay cá nhân
  | { name: 'notebook' }

const STATIC_ROUTES: Record<string, Route> = {
  '/': { name: 'pick' },
  '/profile': { name: 'profile' },
  '/welcome': { name: 'welcome' },
  '/login': { name: 'auth', mode: 'login' },
  '/register': { name: 'auth', mode: 'register' },
  '/forgot-password': { name: 'auth', mode: 'forgot' },
  '/verify': { name: 'verify' },
  '/result': { name: 'result' },
  '/practice/quick': { name: 'quick' },
  '/practice/import': { name: 'import' },
  '/people': { name: 'people' },
  '/practice/session': { name: 'rehearsal' },
  '/practice/presend': { name: 'presend' },
  '/notebook': { name: 'notebook' },
}

export function toPath(route: Route): string {
  if (route.name === 'chat') return `/play/${encodeURIComponent(route.scenarioId)}`
  if (route.name === 'rehearsal') return route.sessionId ? `/practice/session/${encodeURIComponent(route.sessionId)}` : '/practice/session'
  const isSame = (r: Route) => r.name === route.name && (r.name !== 'auth' || (route.name === 'auth' && r.mode === route.mode))
  return Object.keys(STATIC_ROUTES).find((path) => isSame(STATIC_ROUTES[path])) ?? '/'
}

/** Địa chỉ lạ thì về màn chọn kịch bản */
export function parsePath(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/'
  const scenarioId = /^\/play\/([\w-]+)$/.exec(path)?.[1]
  if (scenarioId) return { name: 'chat', scenarioId }
  const sessionId = /^\/practice\/session\/([\w-]+)$/.exec(path)?.[1]
  if (sessionId) return { name: 'rehearsal', sessionId }
  return Object.hasOwn(STATIC_ROUTES, path) ? STATIC_ROUTES[path] : { name: 'pick' }
}

// depth = số màn trong game nằm trước màn này. 0 thì Back sẽ ra khỏi game, nên nút ← không được gọi Back.
const depth = (): number => (history.state as { depth?: number } | null)?.depth ?? 0
export const canGoBack = () => depth() > 0

export function setAddress(route: Route, isReplacing = false): void {
  const path = toPath(route)
  if (isReplacing || path === location.pathname) history.replaceState({ depth: depth() }, '', path)
  else history.pushState({ depth: depth() + 1 }, '', path)
}
