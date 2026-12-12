import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { buildExistingAccountMail, buildRegisterMail, createMailerFromEnv } from './mailer'

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

it('email xác nhận có mã; email báo đã có tài khoản thì không có mã nào', () => {
  expect(buildRegisterMail('ban@example.com', '012345')).toMatchObject({ to: 'ban@example.com', text: expect.stringContaining('012345') })
  expect(buildExistingAccountMail('ban@example.com').text).not.toMatch(/\d{6}/)
})

it('thiếu SMTP: máy dev in mã ra terminal, production thì từ chối chạy', async () => {
  const dev = createMailerFromEnv({})
  await dev!.send(buildRegisterMail('ban@example.com', '012345'))
  expect(vi.mocked(console.log).mock.calls.flat().join()).toContain('012345')
  expect(createMailerFromEnv({ NODE_ENV: 'production' })).toBeNull()
})

it('có SMTP thì tạo được mailer, không cần mạng', () => {
  expect(createMailerFromEnv({ NODE_ENV: 'production', SMTP_USER: 'game@example.com', SMTP_PASSWORD: 'x' })).not.toBeNull()
})
