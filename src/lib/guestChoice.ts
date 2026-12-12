// Máy này đã chọn chơi khách chưa.
import { readLocal, removeLocal, writeLocal } from './localStore'

const KEY = 'do-danh:guest'

export const hasChosenGuest = () => readLocal(KEY) === '1'
export const rememberGuest = () => writeLocal(KEY, '1')
export const forgetGuest = () => removeLocal(KEY)
