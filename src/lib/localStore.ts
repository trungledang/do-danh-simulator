// localStorage không ném lỗi: trình duyệt chặn (chế độ riêng tư) thì chỉ là không nhớ được, game vẫn chạy.
export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // như trên
  }
}

export function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // như trên
  }
}
