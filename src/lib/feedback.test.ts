// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../shared/settings'

const started = vi.fn()
const volumes: number[] = []
class FakeAudio {
  currentTime = 0
  destination = {}
  resume = async () => {}
  createOscillator = () => ({ frequency: {}, connect: (next: unknown) => next, start: started, stop: () => {} })
  createGain = () => ({
    gain: { setValueAtTime: (v: number) => volumes.push(v), exponentialRampToValueAtTime: () => {} },
    connect: (next: unknown) => next,
  })
}
let feedback: typeof import('./feedback')
const vibrate = vi.fn()

beforeEach(async () => {
  vi.resetModules()
  started.mockReset()
  vibrate.mockReset()
  volumes.length = 0
  vi.stubGlobal('AudioContext', FakeAudio)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  feedback = await import('./feedback')
})
afterEach(() => vi.unstubAllGlobals())

it('tắt âm hoặc âm lượng 0 thì không phát gì', () => {
  feedback.configureFeedback({ ...DEFAULT_SETTINGS, isSoundOn: false })
  feedback.playEffect('won')
  feedback.configureFeedback({ ...DEFAULT_SETTINGS, volume: 0 })
  feedback.playEffect('won')
  expect(started).not.toHaveBeenCalled()
})

it('âm lượng thấp thì tiếng nhỏ hơn', () => {
  feedback.configureFeedback({ ...DEFAULT_SETTINGS, volume: 100 })
  feedback.playEffect('send')
  feedback.configureFeedback({ ...DEFAULT_SETTINGS, volume: 20 })
  feedback.playEffect('send')
  expect(volumes[1]).toBeLessThan(volumes[0])
})

it('rung theo cài đặt, tắt âm vẫn rung', () => {
  feedback.configureFeedback({ isSoundOn: false, volume: 60, isVibrationOn: true })
  feedback.playEffect('loss')
  expect(vibrate).toHaveBeenCalledTimes(1)
  feedback.configureFeedback({ isSoundOn: false, volume: 60, isVibrationOn: false })
  feedback.playEffect('loss')
  expect(vibrate).toHaveBeenCalledTimes(1)
})

it('máy không có Web Audio: không ném lỗi', () => {
  vi.stubGlobal('AudioContext', undefined)
  feedback.configureFeedback(DEFAULT_SETTINGS)
  expect(() => feedback.playEffect('won')).not.toThrow()
})
