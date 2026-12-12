// Máy này đã chọn chơi khách chưa. Trình duyệt chặn localStorage thì coi như chưa, không làm hỏng game.
const KEY = 'do-danh:guest'

export function hasChosenGuest(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function rememberGuest(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // chế độ riêng tư: lần sau hỏi lại, không sao
  }
}

export function forgetGuest(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // như trên
  }
}
