import { describe, expect, it } from 'vitest'
import { DOSSIER_LIMITS, type Dossier } from '../../shared/contract'
import { dossierToInput, emptyDossier, normalizeDossier, validateDossier } from './dossierForm'

describe('dossierForm', () => {
  it('chuẩn hoá: cắt khoảng trắng, ô trống thành null, danh sách bỏ trùng và giới hạn số mục', () => {
    const many = Array.from({ length: 12 }, (_, i) => `mục ${i}`)
    const out = normalizeDossier({ ...emptyDossier(), name: '  Mẹ  ', gender: '   ', roleOrJob: ' mẹ mình ', likes: [' hoa ', 'hoa', ''], dislikes: many })
    expect(out.name).toBe('Mẹ')
    expect(out.gender).toBeNull()
    expect(out.roleOrJob).toBe('mẹ mình')
    expect(out.likes).toEqual(['hoa'])
    expect(out.dislikes).toHaveLength(DOSSIER_LIMITS.listItems)
  })

  it('điều thầm mong: null giữ nguyên, chuỗi rỗng là xoá, chữ thì cắt khoảng trắng', () => {
    expect(normalizeDossier({ ...emptyDossier(), name: 'a', secretWish: null }).secretWish).toBeNull()
    expect(normalizeDossier({ ...emptyDossier(), name: 'a', secretWish: '' }).secretWish).toBe('')
    expect(normalizeDossier({ ...emptyDossier(), name: 'a', secretWish: '  được hỏi han ' }).secretWish).toBe('được hỏi han')
  })

  it('kiểm tên bắt buộc và tuổi 1–120', () => {
    expect(validateDossier({ ...emptyDossier(), name: '  ' })?.field).toBe('name')
    expect(validateDossier({ ...emptyDossier(), name: 'Lan', age: 0 })?.field).toBe('age')
    expect(validateDossier({ ...emptyDossier(), name: 'Lan', age: 121 })?.field).toBe('age')
    expect(validateDossier({ ...emptyDossier(), name: 'Lan', age: 50 })).toBeNull()
    expect(validateDossier({ ...emptyDossier(), name: 'Lan', age: null })).toBeNull()
  })

  it('hồ sơ đã lưu thành dữ liệu form, bỏ id và mốc thời gian', () => {
    const saved: Dossier = { ...emptyDossier(), name: 'Lan', likes: ['trà'], id: 'd1', hasSecretWish: true, secretWish: null, hideSecretWish: true, createdAt: 1, updatedAt: 2 }
    const input = dossierToInput(saved)
    expect(input).not.toHaveProperty('id')
    expect(input).not.toHaveProperty('hasSecretWish')
    expect(input).toMatchObject({ name: 'Lan', likes: ['trà'], secretWish: null, hideSecretWish: true })
  })
})
