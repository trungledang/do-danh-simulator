// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAppStorage, panicClear } from './panicClear'
import { createMemoryStore, createVault } from './privacyVault'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('Panic Clear', () => {
  it('xoá mọi khoá `do-danh:` ở localStorage và sessionStorage, giữ khoá của trang khác', () => {
    localStorage.setItem('do-danh:settings', '{}')
    localStorage.setItem('do-danh:guest', '1')
    localStorage.setItem('do-danh:tutorial-seen', '1')
    sessionStorage.setItem('do-danh:nhap', 'x')
    localStorage.setItem('trang-khac', 'giữ')
    expect(clearAppStorage([localStorage, sessionStorage]).sort()).toEqual(['do-danh:guest', 'do-danh:nhap', 'do-danh:settings', 'do-danh:tutorial-seen'])
    expect(localStorage.length).toBe(1)
    expect(localStorage.getItem('trang-khac')).toBe('giữ')
    expect(sessionStorage.length).toBe(0)
  })

  it('kho trong bộ nhớ rỗng hẳn và storage sạch', async () => {
    const vault = createVault({ store: createMemoryStore(), getTtlHours: () => 24 })
    await vault.save({ id: 'a', partnerName: 'Lan', channel: 'chat', chatLang: 'vi', mode: 'ranked', status: 'playing', score: 30, opening: '', turns: [] })
    localStorage.setItem('do-danh:settings', '{}')
    await panicClear({ vault, storages: [localStorage, sessionStorage] })
    expect(await vault.list()).toEqual([])
    expect(localStorage.getItem('do-danh:settings')).toBeNull()
  })

  it('xoá kho lỗi thì storage vẫn đã sạch, lỗi được báo lên để màn nói rõ', async () => {
    localStorage.setItem('do-danh:settings', '{}')
    const vault = { clear: vi.fn().mockRejectedValue(new Error('bị chặn')) }
    await expect(panicClear({ vault, storages: [localStorage] })).rejects.toThrow('bị chặn')
    expect(localStorage.getItem('do-danh:settings')).toBeNull()
  })
})
