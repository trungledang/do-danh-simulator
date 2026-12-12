import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

// Tham số nằm luôn trong chuỗi băm, nên sau này tăng độ khó thì mật khẩu cũ vẫn kiểm tra được.
const COST = { N: 2 ** 15, r: 8, p: 3 }
const KEY_BYTES = 32
const SALT_BYTES = 16

const derive = (password: string, salt: Buffer, keyBytes: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    // NFC: cùng một chữ tiếng Việt gõ bằng bộ gõ khác nhau phải ra cùng một mật khẩu
    scrypt(password.normalize('NFC'), salt, keyBytes, { ...opts, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const key = await derive(password, salt, KEY_BYTES, COST)
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$')
}

// Băm giả để email không tồn tại cũng tốn thời gian như thật: người ngoài không đo được ai có tài khoản.
let decoyHash: Promise<string> | undefined

/** stored = null nghĩa là không có tài khoản: vẫn băm một lần rồi trả false. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const hash = stored ?? (await (decoyHash ??= hashPassword(randomBytes(16).toString('hex'))))
  const [, N, r, p, salt, key] = hash.split('$')
  const expected = Buffer.from(key, 'base64')
  const actual = await derive(password, Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p })
  return timingSafeEqual(actual, expected) && stored !== null
}
