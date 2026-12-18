// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { canGoBack, parsePath, setAddress, toPath, type Route } from './routes'

beforeEach(() => history.replaceState(null, '', '/'))

const ROUTES: Route[] = [
  { name: 'welcome' },
  { name: 'pick' },
  { name: 'profile' },
  { name: 'verify' },
  { name: 'result' },
  { name: 'auth', mode: 'login' },
  { name: 'auth', mode: 'register' },
  { name: 'auth', mode: 'forgot' },
  { name: 'chat', scenarioId: 'me-diem-thap' },
  { name: 'quick' },
  { name: 'import' },
  { name: 'people' },
  { name: 'rehearsal' },
  { name: 'rehearsal', sessionId: 'a1b2-c3' },
  { name: 'presend' },
  { name: 'notebook' },
]

it('mỗi màn một địa chỉ riêng, đọc ngược lại ra đúng màn', () => {
  for (const route of ROUTES) expect(parsePath(toPath(route))).toEqual(route)
  expect(new Set(ROUTES.map(toPath)).size).toBe(ROUTES.length)
})

it.each(['/khong-co', '/play/', '/play/a/b', '/constructor', '/play/%3Cscript%3E', '/practice/session/a/b', '/practice/session/%3Cx%3E'])('địa chỉ lạ %s về màn chọn', (path) => {
  expect(parsePath(path)).toEqual({ name: 'pick' })
})

it('kiểm tra trước khi gửi có địa chỉ riêng', () => {
  expect(toPath({ name: 'presend' })).toBe('/practice/presend')
  expect(parsePath('/practice/presend/')).toEqual({ name: 'presend' })
})

it('dấu / ở cuối vẫn đúng màn', () => expect(parsePath('/login/')).toEqual({ name: 'auth', mode: 'login' }))

it('biết khi nào còn màn trước đó trong game', () => {
  expect(canGoBack()).toBe(false)
  setAddress({ name: 'welcome' }, true)
  expect(canGoBack()).toBe(false)
  setAddress({ name: 'auth', mode: 'login' })
  expect(canGoBack()).toBe(true)
  expect(location.pathname).toBe('/login')
})
