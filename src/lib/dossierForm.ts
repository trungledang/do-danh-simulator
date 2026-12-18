import { DOSSIER_LIMITS, type Dossier, type DossierInput } from '../../shared/contract'
import { fill, uiText, type UiLang } from '../i18n'

// Hàm thuần cho form hồ sơ người quen (v3.0 W2). Server vẫn kiểm lại mọi giới hạn.

export const emptyDossier = (): DossierInput => ({
  name: '',
  avatar: null,
  age: null,
  gender: null,
  roleOrJob: null,
  likes: [],
  dislikes: [],
  commStyle: 'mixed',
  defaultReason: null,
  description: null,
  reasonDifficulty: 'medium',
  secretWish: null,
  hideSecretWish: false,
  chatLang: 'vi',
})

/** Bỏ id và mốc thời gian của hồ sơ đã lưu để sửa. */
export function dossierToInput(d: Dossier): DossierInput {
  const { id: _id, hasSecretWish: _has, createdAt: _c, updatedAt: _u, ...input } = d
  return { ...emptyDossier(), ...input, likes: [...d.likes], dislikes: [...d.dislikes] }
}

const clean = (v: string | null | undefined, max: number): string | null => {
  const t = (v ?? '').trim().slice(0, max)
  return t === '' ? null : t
}

const cleanList = (items: readonly string[]) =>
  [...new Set(items.map((i) => i.trim().slice(0, DOSSIER_LIMITS.listItem)).filter((i) => i !== ''))].slice(0, DOSSIER_LIMITS.listItems)

/**
 * Chuẩn hoá trước khi gửi: cắt khoảng trắng, ô trống thành null.
 * secretWish: null = không có (hồ sơ mới) hoặc giữ nguyên điều đang ẩn (sửa); '' = xoá điều đã lưu.
 */
export function normalizeDossier(input: DossierInput): DossierInput {
  const wish = input.secretWish
  return {
    name: input.name.trim().slice(0, DOSSIER_LIMITS.name),
    avatar: clean(input.avatar, DOSSIER_LIMITS.avatar),
    age: typeof input.age === 'number' && Number.isInteger(input.age) ? input.age : null,
    gender: clean(input.gender, DOSSIER_LIMITS.gender),
    roleOrJob: clean(input.roleOrJob, DOSSIER_LIMITS.roleOrJob),
    likes: cleanList(input.likes),
    dislikes: cleanList(input.dislikes),
    commStyle: input.commStyle,
    defaultReason: clean(input.defaultReason, DOSSIER_LIMITS.defaultReason),
    description: clean(input.description, DOSSIER_LIMITS.description),
    reasonDifficulty: input.reasonDifficulty,
    secretWish: wish === '' ? '' : clean(wish, DOSSIER_LIMITS.secretWish),
    hideSecretWish: input.hideSecretWish,
    chatLang: input.chatLang,
  }
}

/** Lỗi đầu tiên theo ô, null nếu ổn. */
export function validateDossier(input: DossierInput, lang: UiLang = 'vi'): { field: 'name' | 'age'; message: string } | null {
  const text = uiText(lang).practiceUi.dossier
  if (input.name.trim() === '') return { field: 'name', message: text.nameRequired }
  if (input.age !== null && input.age !== undefined && (!Number.isInteger(input.age) || input.age < 1 || input.age > DOSSIER_LIMITS.maxAge))
    return { field: 'age', message: fill(text.ageRange, { max: DOSSIER_LIMITS.maxAge }) }
  return null
}
