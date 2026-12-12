import { expect, it } from 'vitest'
import { hashPassword, verifyPassword } from './password'

it('băm có salt riêng, không chứa mật khẩu, kiểm tra đúng sai chuẩn', async () => {
  const [a, b] = await Promise.all([hashPassword('matkhau-123'), hashPassword('matkhau-123')])
  expect(a).not.toBe(b)
  expect(a).not.toContain('matkhau')
  expect(await verifyPassword('matkhau-123', a)).toBe(true)
  expect(await verifyPassword('matkhau-124', a)).toBe(false)
})

it('không có tài khoản thì luôn false', async () => {
  expect(await verifyPassword('bất kỳ', null)).toBe(false)
})

it('tiếng Việt gõ kiểu tổ hợp hay dựng sẵn đều là một mật khẩu', async () => {
  const hash = await hashPassword('phở bò tái'.normalize('NFC'))
  expect(await verifyPassword('phở bò tái'.normalize('NFD'), hash)).toBe(true)
})
