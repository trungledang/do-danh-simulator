import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { ACCOUNT, type ApiError } from '../../shared/contract'
import type { PendingCode, Store } from '../store'

export const generateCode = () => String(randomInt(10 ** ACCOUNT.CODE_LENGTH)).padStart(ACCOUNT.CODE_LENGTH, '0')

export const hashCode = (code: string) => createHash('sha256').update(code).digest('hex')

type CheckResult = { ok: true; pending: PendingCode } | { ok: false; error: ApiError }

const fail = (error: string): CheckResult => ({ ok: false, error: { error, field: 'code' } })

/** Kiểm tra mã và đếm số lần thử. Đúng thì mã bị xoá ngay: mỗi mã dùng một lần. */
export function checkCode(store: Store, kind: PendingCode['kind'], id: unknown, code: string, now: number): CheckResult {
  const pending = typeof id === 'string' ? store.findPendingCode(id) : null
  if (!pending || pending.kind !== kind || now >= pending.expiresAt) return fail('Mã đã hết hạn, bấm gửi lại mã')

  // Đếm TRƯỚC khi so: gửi nhiều request cùng lúc cũng không có thêm lượt thử.
  const attempts = store.countAttempt(pending.id)
  if (attempts > ACCOUNT.CODE_MAX_ATTEMPTS) return fail('Bạn nhập sai quá nhiều lần, bấm gửi lại mã')

  const isMatch = timingSafeEqual(Buffer.from(hashCode(code)), Buffer.from(pending.codeHash))
  const isReal = kind === 'register' ? pending.profile !== null : pending.userId !== null
  if (!isMatch || !isReal) {
    const left = ACCOUNT.CODE_MAX_ATTEMPTS - attempts
    return fail(left > 0 ? `Mã chưa đúng, còn ${left} lần thử` : 'Bạn nhập sai quá nhiều lần, bấm gửi lại mã')
  }
  store.deletePendingCode(pending.id)
  return { ok: true, pending }
}
