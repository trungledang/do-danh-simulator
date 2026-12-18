import { useEffect, useRef, useState } from 'react'
import type { GameSettings, Me } from '../../shared/contract'
import { DEFAULT_SETTINGS } from '../../shared/settings'
import { getSettings, saveSettings } from './api'
import { configureFeedback } from './feedback'
import { writeLocal } from './localStore'
import { applyAppearance, readSavedSettings, SETTINGS_KEY, watchSystemTheme } from './theme'
import { applyUiLang } from './uiLang'

const SAVE_DELAY_MS = 400 // kéo thanh âm lượng không gọi server mỗi nấc

/** Cỡ chữ, chuyển động, sáng/tối, kiểu chat và ngôn ngữ (F67) đặt ở <html>, phần còn lại do src/index.css lo. */
function applyDisplay(settings: GameSettings): void {
  document.documentElement.dataset.textSize = settings.textSize
  document.documentElement.dataset.motion = settings.motion
  applyAppearance(settings)
  applyUiLang(settings.uiLang)
}

export const isMotionReduced = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

/**
 * Cài đặt luôn nằm trên máy, đổi là áp dụng ngay. Đã đăng nhập thì chép thêm lên tài khoản:
 * tài khoản có sẵn cài đặt thì dùng bản đó, chưa có thì lấy bản trên máy (PRD US9).
 */
export function useSettings(user: Me | null) {
  const [settings, setSettings] = useState(readSavedSettings)
  const [hasSaveError, setHasSaveError] = useState(false)
  const latest = useRef(settings)
  const editCount = useRef(0)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const email = user?.email

  useEffect(() => {
    applyDisplay(settings)
    configureFeedback(settings)
  }, [settings])

  // "Theo máy": hệ điều hành đổi sáng/tối giữa chừng thì đổi theo ngay.
  const { theme, chatStyle } = settings
  useEffect(() => {
    if (theme !== 'system') return
    return watchSystemTheme(() => applyAppearance({ theme, chatStyle }))
  }, [theme, chatStyle])

  function keep(next: GameSettings) {
    latest.current = next
    setSettings(next)
    writeLocal(SETTINGS_KEY, JSON.stringify(next))
  }

  useEffect(() => {
    if (!email) return
    let isStale = false
    const editsBefore = editCount.current
    getSettings()
      .then(({ settings: saved }) => {
        if (isStale) return
        if (saved && editCount.current === editsBefore) keep(saved)
        else return saveSettings(latest.current) // tài khoản mới, hoặc vừa đổi trong lúc chờ
      })
      .catch(() => {}) // mất mạng: dùng bản trên máy
    return () => {
      isStale = true
      clearTimeout(saveTimer.current)
      setHasSaveError(false)
    }
  }, [email])

  function changeSettings(next: GameSettings) {
    editCount.current++
    keep(next)
    if (!email) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveSettings(next).then(
        () => setHasSaveError(false),
        () => setHasSaveError(true),
      )
    }, SAVE_DELAY_MS)
  }

  /** Panic Clear: về mặc định trong bộ nhớ, KHÔNG ghi lại vào localStorage (vừa xoá xong). */
  function resetLocalSettings() {
    clearTimeout(saveTimer.current)
    latest.current = DEFAULT_SETTINGS
    setSettings(DEFAULT_SETTINGS)
  }

  return { settings, changeSettings, resetLocalSettings, hasSaveError }
}
